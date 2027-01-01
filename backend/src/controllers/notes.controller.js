import Note from '../models/Note.js';
import NoteChunk from '../models/NoteChunk.js';
import {
    deleteCloudinaryImage,
    isCloudinaryConfigured,
    uploadImageBuffer,
} from '../config/cloudinary.js';
import {
    indexNote,
    isElasticsearchConfigured,
    reindexNotesForUser,
    removeNoteFromIndex,
    searchNotesInElasticsearch,
} from '../config/elasticsearch.js';
import {
    NOT_FOUND_ANSWER,
    fixNoteGrammar,
    generateRagAnswer,
    isGeminiConfigured,
    isGeminiRateLimitError,
    rewriteFollowUpQuestion,
    suggestNoteTitle,
    summarizeNoteContent,
    transcribeAudioBuffer,
} from '../config/gemini.js';
import { trimConversationHistory } from '../utils/chatHistory.js';
import {
    MAX_IMAGE_SIZE_BYTES,
    MAX_NOTE_IMAGES,
    MAX_NOTE_IMAGES_TOTAL_BYTES,
    checkAndConsumeUsage,
    refundUsage,
    sendLimitExceeded,
} from '../utils/usageLimits.js';
import {
    areTagListsEqual,
    normalizeTagFilter,
    validateTags,
} from '../utils/tags.js';
import {
    enqueueNoteIndex,
    removeNoteChunks,
} from '../utils/ragSync.js';
import {
    getRagMinScore,
    searchNoteChunksByVector,
    smartSearchNotes,
} from '../utils/vectorSearch.js';
import {
    EMBEDDING_MODEL,
    embed,
    isEmbeddingConfigured,
    isEmbeddingRateLimitError,
} from '../utils/embed.js';
import { searchPolicyChunksByVector } from '../utils/privacyPolicyRag.js';

const MAX_NOTE_ATTACHMENTS = MAX_NOTE_IMAGES;
const MIN_SUMMARY_CHARS = 20;

const validateImageBatch = (files) => {
    let totalBytes = 0;
    for (const file of files) {
        const size = file.size ?? file.buffer?.length ?? 0;
        if (size > MAX_IMAGE_SIZE_BYTES) {
            return 'Each image must be 5 MB or smaller.';
        }
        totalBytes += size;
    }
    if (totalBytes > MAX_NOTE_IMAGES_TOTAL_BYTES) {
        return 'Total image attachments must be 15 MB or smaller per upload.';
    }
    return null;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const uploadNoteImages = async (files) => {
    const results = await Promise.allSettled(
        files.map((file) =>
            uploadImageBuffer(file.buffer, {
                folder: 'mindvault/notes',
                transformation: [
                    { width: 1600, crop: 'limit', quality: 'auto', fetch_format: 'auto' },
                ],
            })
        )
    );

    const succeeded = results
        .filter((result) => result.status === 'fulfilled')
        .map((result) => result.value);
    const failed = results.find((result) => result.status === 'rejected');

    if (failed) {
        await Promise.all(succeeded.map((att) => deleteCloudinaryImage(att.publicId)));
        throw failed.reason;
    }

    return succeeded;
};

const parseRemovePublicIds = (rawValue) => {
    if (!rawValue) return [];
    if (Array.isArray(rawValue)) return rawValue.filter((id) => typeof id === 'string');
    if (typeof rawValue === 'string') {
        try {
            const parsed = JSON.parse(rawValue);
            return Array.isArray(parsed) ? parsed.filter((id) => typeof id === 'string') : [];
        } catch {
            return [rawValue];
        }
    }
    return [];
};

const activeFilter = (userId) => ({
    user: userId,
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
});

const DEFAULT_NOTES_LIMIT = 9;
const MAX_NOTES_LIMIT = 50;

export const resolveSortOption = (rawSort) => {
    switch (rawSort) {
        case 'updated':
            return {
                key: 'updated',
                mongoSort: { isPinned: -1, updatedAt: -1, _id: -1 },
                collation: null,
            };
        case 'title':
            return {
                key: 'title',
                mongoSort: { isPinned: -1, title: 1, _id: -1 },
                collation: { locale: 'en', strength: 2 },
            };
        case 'created':
        default:
            return {
                key: 'created',
                mongoSort: { isPinned: -1, createdAt: -1, _id: -1 },
                collation: null,
            };
    }
};

export const sortNotesList = (notes = [], sortKey = 'created') =>
    [...notes].sort((a, b) => {
        const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
        if (pinDiff !== 0) return pinDiff;

        if (sortKey === 'title') {
            const titleDiff = String(a.title || '').localeCompare(
                String(b.title || ''),
                'en',
                { sensitivity: 'base' }
            );
            if (titleDiff !== 0) return titleDiff;
        } else if (sortKey === 'updated') {
            const updatedDiff =
                new Date(b.updatedAt || b.createdAt || 0).getTime() -
                new Date(a.updatedAt || a.createdAt || 0).getTime();
            if (updatedDiff !== 0) return updatedDiff;
        } else {
            const createdDiff =
                new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
            if (createdDiff !== 0) return createdDiff;
        }

        return String(b._id || '').localeCompare(String(a._id || ''));
    });

const isTruthyParam = (val) => val === '1' || val === 'true';

const applyNoteFilters = (baseFilter, query = {}) => {
    const filter = { ...baseFilter };
    const tagFilter = normalizeTagFilter(query.tag);
    if (tagFilter) {
        filter.tags = tagFilter;
    }
    if (query.filter === 'summarized' || isTruthyParam(query.summarized)) {
        filter.summary = { $exists: true, $nin: ['', null] };
    }
    if (isTruthyParam(query.pinned)) {
        filter.isPinned = true;
    }
    if (isTruthyParam(query.images)) {
        filter['attachments.0'] = { $exists: true };
    }
    return {
        filter,
        tagFilter,
        summarizedOnly: query.filter === 'summarized' || isTruthyParam(query.summarized),
        pinnedOnly: isTruthyParam(query.pinned),
        imagesOnly: isTruthyParam(query.images),
    };
};

async function getAllNotes(req, res) {
    try {
        const { filter } = applyNoteFilters(activeFilter(req.user._id), req.query);

        const wantsPagination = req.query.page !== undefined || req.query.limit !== undefined;
        const { mongoSort, collation } = resolveSortOption(req.query.sort);

        const applySort = (query) => {
            const sorted = query.sort(mongoSort);
            return collation && typeof sorted.collation === 'function'
                ? sorted.collation(collation)
                : sorted;
        };

        // Keep plain array response when no pagination params are passed (e.g. ProfilePage overview)
        if (!wantsPagination) {
            const notes = await applySort(Note.find(filter));
            return res.status(200).json(notes);
        }

        const parsedPage = Number.parseInt(req.query.page, 10);
        const parsedLimit = Number.parseInt(req.query.limit, 10);
        const page = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : 1;
        const limit =
            Number.isFinite(parsedLimit) && parsedLimit > 0
                ? Math.min(parsedLimit, MAX_NOTES_LIMIT)
                : DEFAULT_NOTES_LIMIT;

        const [notes, total, pinnedCount] = await Promise.all([
            applySort(Note.find(filter))
                .skip((page - 1) * limit)
                .limit(limit),
            Note.countDocuments(filter),
            Note.countDocuments({ ...filter, isPinned: true }),
        ]);

        const totalPages = Math.max(1, Math.ceil(total / limit));
        const hasMore = page < totalPages;

        return res.status(200).json({
            notes,
            pagination: {
                page,
                limit,
                total,
                pinnedCount,
                totalPages,
                hasMore,
            },
        });
    } catch (error) {
        console.error("Error fetching notes:", error);
        return res.status(500).json({ message: "Internal Server Error in Fetching Notes" });
    }
}

async function getArchivedNotes(req, res) {
    try {
        const notes = await Note.find({
            user: req.user._id,
            isDeleted: { $ne: true },
            isArchived: true,
        }).sort({ archivedAt: -1, updatedAt: -1 });
        res.status(200).json(notes);
    } catch (error) {
        console.error("Error fetching archived notes:", error);
        res.status(500).json({ message: "Internal Server Error in Fetching Archived Notes" });
    }
}

async function getTrashNotes(req, res) {
    try {
        const notes = await Note.find({
            user: req.user._id,
            isDeleted: true,
        }).sort({ deletedAt: -1 });
        res.status(200).json(notes);
    } catch (error) {
        console.error("Error fetching trash notes:", error);
        res.status(500).json({ message: "Internal Server Error in Fetching Recycle Bin" });
    }
}

async function getUserTags(req, res) {
    try {
        const tags = await Note.aggregate([
            { $match: activeFilter(req.user._id) },
            { $unwind: '$tags' },
            { $group: { _id: '$tags', count: { $sum: 1 } } },
            { $sort: { count: -1, _id: 1 } },
            { $project: { _id: 0, tag: '$_id', count: 1 } },
        ]);
        return res.status(200).json({ tags });
    } catch (error) {
        console.error('Error fetching user tags:', error);
        return res.status(500).json({ message: 'Failed to load tags.' });
    }
}

async function searchNotes(req, res) {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    const wantsSmartSearch = req.query.mode === 'smart';

    try {
        // Always derive owner strictly from authenticated session, never request params
        const sessionUserId = req.user._id;
        const {
            filter: baseFilter,
            tagFilter,
            summarizedOnly,
            pinnedOnly,
            imagesOnly,
        } = applyNoteFilters(activeFilter(sessionUserId), req.query);
        const { key: sortKey, mongoSort, collation } = resolveSortOption(req.query.sort);
        const hasExplicitSort =
            req.query.sort === 'updated' ||
            req.query.sort === 'title' ||
            req.query.sort === 'created';

        const applySearchSort = (q) => {
            const sorted = q.sort(mongoSort);
            return collation && typeof sorted.collation === 'function'
                ? sorted.collation(collation)
                : sorted;
        };

        if (!query) {
            const notes = await applySearchSort(Note.find(baseFilter));
            return res.status(200).json({ notes, total: notes.length, engine: 'mongodb' });
        }

        let fellBackFromSmart = false;
        let smartUsageEventId = null;
        if (wantsSmartSearch) {
            const smartUsage = await checkAndConsumeUsage({
                userId: sessionUserId,
                action: 'smart_search',
            });
            if (!smartUsage.allowed) {
                return sendLimitExceeded(res, smartUsage);
            }
            smartUsageEventId = smartUsage.eventId;

            try {
                const smartResult = await smartSearchNotes({
                    userId: sessionUserId,
                    query,
                    baseFilter,
                });
                const notes = hasExplicitSort
                    ? sortNotesList(smartResult.notes, sortKey)
                    : smartResult.notes;
                return res.status(200).json({
                    notes,
                    total: notes.length,
                    engine: 'vector',
                    fallback: false,
                });
            } catch (vectorError) {
                await refundUsage(smartUsageEventId);
                fellBackFromSmart = true;
                console.warn('Smart vector search failed, falling back to keyword search:', vectorError.message);
            }
        }

        if (isElasticsearchConfigured()) {
            try {
                const result = await searchNotesInElasticsearch({
                    userId: sessionUserId,
                    query,
                    tag: tagFilter,
                    summarizedOnly,
                    pinnedOnly,
                    imagesOnly,
                });

                const sortedNotes = sortNotesList(result?.notes || [], sortKey);
                return res.status(200).json({
                    notes: sortedNotes,
                    total: result?.total ?? sortedNotes.length,
                    engine: 'elasticsearch',
                    fallback: fellBackFromSmart,
                });
            } catch (esError) {
                console.warn('Elasticsearch search failed, falling back to MongoDB:', esError.message);
                const regex = new RegExp(escapeRegex(query), 'i');
                const notes = await applySearchSort(
                    Note.find({
                        ...baseFilter,
                        $or: [{ title: regex }, { content: regex }, { tags: regex }],
                    })
                        .select('title content tags isPinned summary attachments createdAt updatedAt')
                ).lean();
                return res.status(200).json({
                    notes,
                    total: notes.length,
                    engine: 'mongodb-fallback',
                    fallback: fellBackFromSmart,
                });
            }
        }

        const regex = new RegExp(escapeRegex(query), 'i');
        const notes = await applySearchSort(
            Note.find({
                ...baseFilter,
                $or: [{ title: regex }, { content: regex }, { tags: regex }],
            })
                .select('title content tags isPinned summary attachments createdAt updatedAt')
        ).lean();

        return res.status(200).json({
            notes,
            total: notes.length,
            engine: 'mongodb',
            fallback: fellBackFromSmart,
        });
    } catch (error) {
        console.error('Error searching notes:', error);
        return res.status(500).json({ message: 'Internal Server Error in Searching Notes' });
    }
}

const MAX_ASK_QUESTION_CHARS = 500;
const TOP_RAG_CHUNKS = 5;

const stripChunkHeader = (text = '') =>
    String(text || '')
        .replace(/^Title:[^\n]*\n(?:Tags:[^\n]*\n)?\s*/, '')
        .trim();

const buildSnippet = (text = '', maxLen = 180) => {
    const clean = stripChunkHeader(text).replace(/\s+/g, ' ').trim();
    if (clean.length <= maxLen) return clean;
    return `${clean.slice(0, maxLen).trimEnd()}...`;
};

async function askNotes(req, res) {
    let usageEventId = null;
    let activeProvider = 'embedding';

    try {
        const question =
            typeof req.body?.question === 'string' ? req.body.question.trim() : '';
        if (!question) {
            return res.status(400).json({ message: 'Please enter a question.' });
        }
        if (question.length > MAX_ASK_QUESTION_CHARS) {
            return res.status(400).json({
                message: `Question must be ${MAX_ASK_QUESTION_CHARS} characters or fewer.`,
            });
        }

        if (!isEmbeddingConfigured() || !isGeminiConfigured()) {
            return res.status(503).json({
                message: 'Gemini is not configured yet (GEMINI_API_KEY).',
            });
        }

        // Always derive user strictly from session
        const sessionUserId = req.user._id;
        // Enforce server-side token-budget window on untrusted client history (never stored)
        const trimmedHistory = trimConversationHistory(req.body?.history);

        const usage = await checkAndConsumeUsage({
            userId: sessionUserId,
            action: 'rag_ask',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        let searchQuestion = question;
        if (trimmedHistory.length > 0) {
            activeProvider = 'gemini';
            searchQuestion = await rewriteFollowUpQuestion({
                question,
                history: trimmedHistory,
            });
        }
        const rewrittenQuestion =
            trimmedHistory.length > 0 && searchQuestion !== question ? searchQuestion : null;

        activeProvider = 'embedding';
        const minScore = getRagMinScore();
        const [queryVector] = await embed([searchQuestion], 'query', {
            maxRetries: 0,
            waitForBudget: false,
        });

        let noteHits = [];
        let noteSearchError = null;
        try {
            noteHits = await searchNoteChunksByVector({
                userId: sessionUserId,
                query: searchQuestion,
                queryVector,
                limit: TOP_RAG_CHUNKS,
                numCandidates: 100,
                minScore,
            });
        } catch (err) {
            // An unindexed or unavailable notes vector index must not block Privacy Policy answers
            noteSearchError = err;
            console.warn('Note vector search unavailable; continuing with policy chunks:', err.message);
        }

        const policyHits = await searchPolicyChunksByVector({
            queryVector,
            limit: TOP_RAG_CHUNKS,
            minScore,
        });

        const uniqueNoteIds = [...new Set(noteHits.map((h) => String(h.noteId)))];
        const activeNotes =
            uniqueNoteIds.length > 0
                ? await Note.find({
                    _id: { $in: uniqueNoteIds },
                    ...activeFilter(sessionUserId),
                })
                    .select('title tags')
                    .lean()
                : [];

        const noteById = new Map(activeNotes.map((n) => [String(n._id), n]));
        const enrichedNoteChunks = noteHits
            .filter((hit) => noteById.has(String(hit.noteId)))
            .map((hit) => ({
                sourceType: 'note',
                noteId: String(hit.noteId),
                title: noteById.get(String(hit.noteId))?.title || 'Untitled Note',
                chunkIndex: hit.chunkIndex ?? 0,
                text: hit.text,
                score: Number(hit.score || 0),
            }))
            .sort((a, b) => b.score - a.score);

        // No relevant notes or policy sections -> keep unindexed/partially indexed notices when notes are missing
        if (enrichedNoteChunks.length === 0 && policyHits.length === 0) {
            if (noteSearchError) {
                throw noteSearchError;
            }
            const [activeNoteCount, indexedNoteIds] = await Promise.all([
                Note.countDocuments(activeFilter(sessionUserId)),
                NoteChunk.distinct('noteId', {
                    user: sessionUserId,
                    model: EMBEDDING_MODEL,
                }),
            ]);
            const indexedNoteCount = Array.isArray(indexedNoteIds) ? indexedNoteIds.length : 0;

            if (activeNoteCount > 0 && indexedNoteCount === 0) {
                return res.status(200).json({
                    found: false,
                    answer: "Your notes haven't been indexed for Ask yet. Please wait for background indexing to finish, or check back after setup completes.",
                    sources: [],
                    reason: 'notes_not_indexed',
                    activeNoteCount,
                    indexedNoteCount: 0,
                    remaining: usage.remaining,
                });
            }

            if (indexedNoteCount > 0 && indexedNoteCount < activeNoteCount) {
                return res.status(200).json({
                    found: false,
                    answer: `Your notes are only partially indexed (${indexedNoteCount} of ${activeNoteCount} active notes indexed), so this question couldn't be matched yet.`,
                    sources: [],
                    reason: 'notes_partially_indexed',
                    activeNoteCount,
                    indexedNoteCount,
                    remaining: usage.remaining,
                });
            }

            return res.status(200).json({
                found: false,
                answer: NOT_FOUND_ANSWER,
                sources: [],
                reason: 'no_relevant_notes',
                remaining: usage.remaining,
            });
        }

        // Merge up to TOP_RAG_CHUNKS (5): reserve up to 2 slots for authoritative policy hits
        // when both notes and policy match so contradicting notes cannot crowd out the policy.
        const maxReservedPolicy = enrichedNoteChunks.length > 0 ? 2 : TOP_RAG_CHUNKS;
        const selectedPolicy = policyHits.slice(0, maxReservedPolicy);
        const remainingSlots = Math.max(0, TOP_RAG_CHUNKS - selectedPolicy.length);
        const selectedNotes = enrichedNoteChunks.slice(0, remainingSlots);
        const combinedChunks = [...selectedPolicy, ...selectedNotes]
            .sort((a, b) => b.score - a.score)
            .slice(0, TOP_RAG_CHUNKS);

        activeProvider = 'gemini';
        const ragResult = await generateRagAnswer({
            question: searchQuestion,
            chunks: combinedChunks,
        });

        const citedSources = Array.isArray(ragResult.citedSources) && ragResult.citedSources.length > 0
            ? ragResult.citedSources
            : (ragResult.citedNoteIds || []).map((noteId) => ({ sourceType: 'note', noteId }));

        // If Gemini says the answer isn't in the chunks -> show NO source links; keep quota consumed
        if (!ragResult.found || citedSources.length === 0) {
            return res.status(200).json({
                found: false,
                answer: NOT_FOUND_ANSWER,
                sources: [],
                reason: 'answer_not_in_notes',
                rewrittenQuestion,
                remaining: usage.remaining,
            });
        }

        // Deduplicate multiple chunks from the same note or policy section while keeping accurate counts
        const citedKeys = new Set(
            citedSources.map((s) =>
                s.sourceType === 'policy' ? `policy:${s.sectionId}` : `note:${s.noteId}`
            )
        );
        const sourceMap = new Map();
        for (const chunk of combinedChunks) {
            const isPolicy = chunk.sourceType === 'policy';
            const key = isPolicy ? `policy:${chunk.sectionId}` : `note:${chunk.noteId}`;
            if (!citedKeys.has(key)) continue;

            const prev = sourceMap.get(key);
            if (!prev) {
                sourceMap.set(
                    key,
                    isPolicy
                        ? {
                            sourceType: 'policy',
                            sectionId: chunk.sectionId,
                            title: 'Privacy Policy',
                            sectionTitle: chunk.sectionTitle,
                            url: chunk.url || `/privacy#${chunk.sectionId}`,
                            score: Number(chunk.score.toFixed(4)),
                            matchedChunks: 1,
                            snippet: buildSnippet(chunk.text),
                        }
                        : {
                            sourceType: 'note',
                            noteId: chunk.noteId,
                            title: chunk.title,
                            score: Number(chunk.score.toFixed(4)),
                            matchedChunks: 1,
                            snippet: buildSnippet(chunk.text),
                        }
                );
            } else {
                prev.matchedChunks += 1;
                if (chunk.score > prev.score) {
                    prev.score = Number(chunk.score.toFixed(4));
                    prev.snippet = buildSnippet(chunk.text);
                }
            }
        }

        const sources = Array.from(sourceMap.values()).sort((a, b) => b.score - a.score);

        return res.status(200).json({
            found: true,
            answer: ragResult.answer,
            sources,
            chunksConsidered: combinedChunks.length,
            rewrittenQuestion,
            remaining: usage.remaining,
        });
    } catch (error) {
        // Refund ask quota ONLY on service failures (embedding / Atlas / Gemini errors)
        await refundUsage(usageEventId);
        console.error('Error in askNotes:', error.message);

        if (activeProvider === 'embedding' && isEmbeddingRateLimitError(error)) {
            return res.status(429).json({
                message: 'Gemini embedding service is currently rate-limited. Please wait a minute and try again. Your Ask quota was refunded.',
            });
        }
        if (activeProvider === 'gemini' && isGeminiRateLimitError(error)) {
            return res.status(429).json({
                message: 'Gemini is currently rate-limited. Please wait a minute and try again. Your Ask quota was refunded.',
            });
        }

        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : 'Failed to answer your question.',
        });
    }
}

async function reindexUserNotes(req, res) {
    if (!isElasticsearchConfigured()) {
        return res.status(503).json({
            message: 'Elasticsearch is not configured yet. Set ELASTICSEARCH_NODE to enable indexing.',
        });
    }

    try {
        const indexed = await reindexNotesForUser(req.user._id);
        return res.status(200).json({ message: `Indexed ${indexed} note(s).`, indexed });
    } catch (error) {
        console.error('Error reindexing notes:', error);
        return res.status(500).json({ message: 'Failed to reindex notes.' });
    }
}

async function getNoteById(req, res) {
    try {
        const existingNote = await Note.findOne({ _id: req.params.id, user: req.user._id });
        if (!existingNote) {
            return res.status(404).json({ message: `Note with id:${req.params.id} Not Found` });
        }

        res.status(200).json({ existingNote });
    } catch (error) {
        console.error("Error in fetching note:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

async function createNote(req, res) {
    let uploadedAttachments = [];
    let usageEventId = null;
    try {
        const title = req.body.title?.trim();
        const content = req.body.content?.trim();
        const files = req.files || [];

        if (!title || !content) {
            return res.status(400).json({ message: "Title and content are required." });
        }

        const tagResult = validateTags(req.body.tags);
        if (!tagResult.valid) {
            return res.status(400).json({ message: tagResult.error });
        }

        if (files.length > MAX_NOTE_ATTACHMENTS) {
            return res.status(400).json({
                message: `You can attach up to ${MAX_NOTE_ATTACHMENTS} images per note.`,
            });
        }

        if (files.length > 0) {
            const batchError = validateImageBatch(files);
            if (batchError) {
                return res.status(400).json({ message: batchError });
            }
            if (!isCloudinaryConfigured()) {
                return res.status(503).json({
                    message: "Cloudinary is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
                });
            }
            const usage = await checkAndConsumeUsage({
                userId: req.user._id,
                action: 'note_image_upload',
            });
            if (!usage.allowed) {
                return sendLimitExceeded(res, usage);
            }
            usageEventId = usage.eventId;
            uploadedAttachments = await uploadNoteImages(files);
        }

        const newNote = new Note({
            title,
            content,
            tags: tagResult.tags,
            user: req.user._id,
            attachments: uploadedAttachments,
            isPinned: false,
            isDeleted: false,
            deletedAt: null,
        });

        const savedNote = await newNote.save();
        await Promise.all([
            indexNote(savedNote),
            enqueueNoteIndex(savedNote),
        ]);
        res.status(201).json({ savedNote });
    } catch (error) {
        await refundUsage(usageEventId);
        if (uploadedAttachments.length > 0) {
            await Promise.all(
                uploadedAttachments.map((att) => deleteCloudinaryImage(att.publicId))
            );
        }
        console.error("Error in creating Note:", error);
        res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Internal Server Error",
        });
    }
}

async function updateNote(req, res) {
    let uploadedAttachments = [];
    let usageEventId = null;
    try {
        const existingNote = await Note.findOne({ _id: req.params.id, user: req.user._id });
        if (!existingNote) {
            return res.status(404).json({ message: "Note Not Found" });
        }
        if (existingNote.isDeleted) {
            return res.status(409).json({
                message: "This note is in the Recycle Bin. Restore it before editing.",
            });
        }

        const title = req.body.title !== undefined ? req.body.title.trim() : existingNote.title;
        const content = req.body.content !== undefined ? req.body.content.trim() : existingNote.content;

        if (!title || !content) {
            return res.status(400).json({ message: "Title and content cannot be empty." });
        }

        const tagResult = validateTags(req.body.tags);
        if (!tagResult.valid) {
            return res.status(400).json({ message: tagResult.error });
        }
        const prevTags = Array.isArray(existingNote.tags) ? existingNote.tags : [];
        const nextTags = tagResult.provided ? tagResult.tags : prevTags;

        const existingPublicIds = new Set(
            (existingNote.attachments || []).map((att) => att.publicId)
        );
        const idsToRemove = new Set(
            parseRemovePublicIds(req.body.removePublicIds).filter((id) =>
                existingPublicIds.has(id)
            )
        );

        const keptAttachments = (existingNote.attachments || []).filter(
            (att) => !idsToRemove.has(att.publicId)
        );
        const files = req.files || [];

        if (keptAttachments.length + files.length > MAX_NOTE_ATTACHMENTS) {
            return res.status(400).json({
                message: `You can keep up to ${MAX_NOTE_ATTACHMENTS} images per note.`,
            });
        }

        if (files.length > 0) {
            const batchError = validateImageBatch(files);
            if (batchError) {
                return res.status(400).json({ message: batchError });
            }
            if (!isCloudinaryConfigured()) {
                return res.status(503).json({
                    message: "Cloudinary is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
                });
            }
            const usage = await checkAndConsumeUsage({
                userId: req.user._id,
                action: 'note_image_upload',
            });
            if (!usage.allowed) {
                return sendLimitExceeded(res, usage);
            }
            usageEventId = usage.eventId;
            uploadedAttachments = await uploadNoteImages(files);
        }

        const prevCoverUrl = existingNote.attachments?.[0]?.url || '';
        const prevAttachmentCount = existingNote.attachments?.length || 0;
        const nextAttachments = [...keptAttachments, ...uploadedAttachments];
        const nextCoverUrl = nextAttachments[0]?.url || '';

        const ragContentChanged =
            existingNote.title !== title ||
            existingNote.content !== content ||
            !areTagListsEqual(prevTags, nextTags);

        const shouldReindex =
            ragContentChanged ||
            prevCoverUrl !== nextCoverUrl ||
            prevAttachmentCount !== nextAttachments.length;

        existingNote.title = title;
        existingNote.content = content;
        existingNote.tags = nextTags;
        existingNote.attachments = nextAttachments;

        const updatedNote = await existingNote.save();
        if (shouldReindex) {
            await indexNote(updatedNote);
        }
        if (ragContentChanged) {
            await enqueueNoteIndex(updatedNote);
        }

        if (idsToRemove.size > 0) {
            await Promise.all(
                Array.from(idsToRemove).map((publicId) => deleteCloudinaryImage(publicId))
            );
        }

        res.status(200).json({ updatedNote });
    } catch (error) {
        await refundUsage(usageEventId);
        if (uploadedAttachments.length > 0) {
            await Promise.all(
                uploadedAttachments.map((att) => deleteCloudinaryImage(att.publicId))
            );
        }
        console.error("Error in updating the Note:", error);
        res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Internal Server Error",
        });
    }
}

async function toggleArchiveNote(req, res) {
    try {
        const note = await Note.findOne({
            _id: req.params.id,
            user: req.user._id,
            isDeleted: { $ne: true },
        });
        if (!note) {
            return res.status(404).json({ message: "Note not found" });
        }

        const nextArchived =
            typeof req.body?.isArchived === 'boolean' ? req.body.isArchived : !note.isArchived;

        note.isArchived = nextArchived;
        note.archivedAt = nextArchived ? new Date() : null;
        if (nextArchived) {
            note.isPinned = false;
        }
        const updatedNote = await note.save();

        if (nextArchived) {
            await Promise.all([
                removeNoteFromIndex(updatedNote._id),
                removeNoteChunks(updatedNote._id, req.user._id),
            ]);
        } else {
            await Promise.all([
                indexNote(updatedNote),
                enqueueNoteIndex(updatedNote),
            ]);
        }

        return res.status(200).json({
            note: updatedNote,
            message: nextArchived ? "Note archived." : "Note unarchived.",
        });
    } catch (error) {
        console.error("Error toggling archive:", error);
        return res.status(500).json({ message: "Failed to update archive status." });
    }
}

async function togglePinNote(req, res) {
    try {
        const note = await Note.findOne({ _id: req.params.id, ...activeFilter(req.user._id) });
        if (!note) {
            return res.status(404).json({ message: "Note not found" });
        }

        note.isPinned =
            typeof req.body?.isPinned === 'boolean' ? req.body.isPinned : !note.isPinned;
        const updatedNote = await note.save();
        await indexNote(updatedNote);

        return res.status(200).json({ note: updatedNote });
    } catch (error) {
        console.error("Error toggling pin:", error);
        return res.status(500).json({ message: "Failed to update pin status." });
    }
}

async function summarizeNote(req, res) {
    let usageEventId = null;
    try {
        if (!isGeminiConfigured()) {
            return res.status(503).json({
                message: "Gemini is not configured yet. Set GEMINI_API_KEY in backend/.env.",
            });
        }

        const note = await Note.findOne({ _id: req.params.id, ...activeFilter(req.user._id) });
        if (!note) {
            return res.status(404).json({ message: "Note not found" });
        }

        const content = (req.body?.content ?? note.content ?? '').trim();
        const title = (req.body?.title ?? note.title ?? '').trim();

        if (content.length < MIN_SUMMARY_CHARS) {
            return res.status(400).json({
                message: `Write at least ${MIN_SUMMARY_CHARS} characters before generating a summary.`,
            });
        }

        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'ai_request',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const hadSummary = Boolean(note.summary);
        const summary = await summarizeNoteContent({ title, content });
        note.summary = summary;
        note.summaryUpdatedAt = new Date();
        await note.save();

        // Only reindex when hasSummary flips from false -> true
        if (!hadSummary) {
            await indexNote(note);
        }

        return res.status(200).json({
            summary: note.summary,
            summaryUpdatedAt: note.summaryUpdatedAt,
            note,
        });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error("Error summarizing note:", error);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Failed to generate summary.",
        });
    }
}

async function fixGrammar(req, res) {
    let usageEventId = null;
    try {
        if (!isGeminiConfigured()) {
            return res.status(503).json({
                message: "Gemini is not configured yet. Set GEMINI_API_KEY in backend/.env.",
            });
        }

        const title = typeof req.body?.title === 'string' ? req.body.title : '';
        const content = typeof req.body?.content === 'string' ? req.body.content : '';
        if (!title.trim() && !content.trim()) {
            return res.status(400).json({ message: "Write a title or description before fixing grammar." });
        }

        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'ai_request',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const corrected = await fixNoteGrammar({ title, content });
        return res.status(200).json(corrected);
    } catch (error) {
        await refundUsage(usageEventId);
        console.error("Error fixing grammar:", error);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Failed to fix grammar.",
        });
    }
}

async function suggestTitle(req, res) {
    let usageEventId = null;
    try {
        if (!isGeminiConfigured()) {
            return res.status(503).json({
                message: "Gemini is not configured yet. Set GEMINI_API_KEY in backend/.env.",
            });
        }

        const content = typeof req.body?.content === 'string' ? req.body.content.trim() : '';
        if (!content) {
            return res.status(400).json({ message: "Write a description first to suggest a title." });
        }

        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'ai_request',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const title = await suggestNoteTitle({ content });
        return res.status(200).json({ title });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error("Error suggesting title:", error);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Failed to suggest a title.",
        });
    }
}

async function transcribeVoiceNote(req, res) {
    let usageEventId = null;
    try {
        if (!isGeminiConfigured()) {
            return res.status(503).json({
                message: "Gemini is not configured yet. Set GEMINI_API_KEY in backend/.env.",
            });
        }

        if (!req.file?.buffer?.length) {
            return res.status(400).json({ message: "No audio recording received." });
        }

        const usage = await checkAndConsumeUsage({
            userId: req.user._id,
            action: 'ai_request',
        });
        if (!usage.allowed) {
            return sendLimitExceeded(res, usage);
        }
        usageEventId = usage.eventId;

        const text = await transcribeAudioBuffer({
            buffer: req.file.buffer,
            mimeType: req.file.mimetype,
        });

        return res.status(200).json({ text });
    } catch (error) {
        await refundUsage(usageEventId);
        console.error("Error transcribing audio:", error);
        return res.status(error.statusCode || 500).json({
            message: error.statusCode ? error.message : "Failed to transcribe audio.",
        });
    }
}

// Soft delete: moves note to Recycle Bin and removes from search index (keeps attachments for restore)
async function deleteNote(req, res) {
    try {
        const note = await Note.findOne({ _id: req.params.id, user: req.user._id });
        if (!note) {
            return res.status(404).json({ message: "Note not found" });
        }

        note.isDeleted = true;
        note.deletedAt = new Date();
        note.isPinned = false;
        note.isArchived = false;
        note.archivedAt = null;
        await note.save();

        await Promise.all([
            removeNoteFromIndex(note._id),
            removeNoteChunks(note._id, req.user._id),
        ]);

        res.status(200).json({ message: "Note moved to Recycle Bin.", note });
    } catch (error) {
        console.error("Unable to move note to Recycle Bin:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
}

async function restoreNote(req, res) {
    try {
        const note = await Note.findOne({
            _id: req.params.id,
            user: req.user._id,
            isDeleted: true,
        });
        if (!note) {
            return res.status(404).json({ message: "Note not found in Recycle Bin." });
        }

        note.isDeleted = false;
        note.deletedAt = null;
        await note.save();

        await Promise.all([
            indexNote(note),
            enqueueNoteIndex(note),
        ]);

        return res.status(200).json({ message: "Note restored.", note });
    } catch (error) {
        console.error("Error restoring note:", error);
        return res.status(500).json({ message: "Failed to restore note." });
    }
}

async function permanentDeleteNote(req, res) {
    try {
        const deletedNote = await Note.findOneAndDelete({
            _id: req.params.id,
            user: req.user._id,
        });
        if (!deletedNote) {
            return res.status(404).json({ message: "Note not found" });
        }

        if (deletedNote.attachments?.length > 0) {
            await Promise.all(
                deletedNote.attachments.map((att) => deleteCloudinaryImage(att.publicId))
            );
        }

        await Promise.all([
            removeNoteFromIndex(deletedNote._id),
            removeNoteChunks(deletedNote._id, req.user._id),
        ]);

        return res.status(200).json({ message: "Note permanently deleted.", deletedNote });
    } catch (error) {
        console.error("Error permanently deleting note:", error);
        return res.status(500).json({ message: "Internal Server Error" });
    }
}

async function emptyTrash(req, res) {
    try {
        const trashedNotes = await Note.find({
            user: req.user._id,
            isDeleted: true,
        }).select('_id attachments');

        if (trashedNotes.length === 0) {
            return res.status(200).json({ message: "Recycle Bin is already empty.", deletedCount: 0 });
        }

        const publicIds = trashedNotes.flatMap((note) =>
            (note.attachments || []).map((att) => att.publicId).filter(Boolean)
        );

        await Promise.all([
            ...publicIds.map((publicId) => deleteCloudinaryImage(publicId)),
            ...trashedNotes.map((note) => removeNoteFromIndex(note._id)),
            ...trashedNotes.map((note) => removeNoteChunks(note._id, req.user._id)),
        ]);

        const result = await Note.deleteMany({
            user: req.user._id,
            isDeleted: true,
        });

        return res.status(200).json({
            message: `Permanently deleted ${result.deletedCount} note(s).`,
            deletedCount: result.deletedCount,
        });
    } catch (error) {
        console.error("Error emptying Recycle Bin:", error);
        return res.status(500).json({ message: "Failed to empty Recycle Bin." });
    }
}

export {
    getAllNotes,
    getUserTags,
    getArchivedNotes,
    getTrashNotes,
    searchNotes,
    askNotes,
    reindexUserNotes,
    getNoteById,
    createNote,
    updateNote,
    toggleArchiveNote,
    togglePinNote,
    summarizeNote,
    fixGrammar,
    suggestTitle,
    transcribeVoiceNote,
    deleteNote,
    restoreNote,
    permanentDeleteNote,
    emptyTrash,
};

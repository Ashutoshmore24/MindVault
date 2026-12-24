import Note from '../models/Note.js';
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

const MAX_NOTE_ATTACHMENTS = 5;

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

async function getAllNotes(req, res) {
    try {
        const notes = await Note.find({user:req.user._id}).sort({createdAt:-1});  //newest one
        res.status(200).json(notes);
    } catch (error) {
        res.status(500).json({ message : "Internal Server Error in Fetching Notes" });
        console.log("Error fetching notes:", error);
    }
    
}

async function searchNotes(req, res) {
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    try {
        if (!query) {
            const notes = await Note.find({ user: req.user._id }).sort({ createdAt: -1 });
            return res.status(200).json({ notes, total: notes.length, engine: 'mongodb' });
        }

        if (isElasticsearchConfigured()) {
            try {
                const result = await searchNotesInElasticsearch({
                    userId: req.user._id,
                    query,
                });

                const ids = result?.ids || [];
                if (ids.length === 0) {
                    return res.status(200).json({ notes: [], total: 0, engine: 'elasticsearch' });
                }

                const matchingNotes = await Note.find({
                    _id: { $in: ids },
                    user: req.user._id,
                });
                const noteMap = new Map(matchingNotes.map((note) => [note._id.toString(), note]));
                const orderedNotes = ids.map((id) => noteMap.get(id)).filter(Boolean);

                return res.status(200).json({
                    notes: orderedNotes,
                    total: orderedNotes.length,
                    engine: 'elasticsearch',
                });
            } catch (esError) {
                console.warn('Elasticsearch search failed, falling back to MongoDB:', esError.message);
                const regex = new RegExp(escapeRegex(query), 'i');
                const notes = await Note.find({
                    user: req.user._id,
                    $or: [{ title: regex }, { content: regex }],
                }).sort({ createdAt: -1 });
                return res.status(200).json({
                    notes,
                    total: notes.length,
                    engine: 'mongodb-fallback',
                });
            }
        }

        const regex = new RegExp(escapeRegex(query), 'i');
        const notes = await Note.find({
            user: req.user._id,
            $or: [{ title: regex }, { content: regex }],
        }).sort({ createdAt: -1 });

        return res.status(200).json({
            notes,
            total: notes.length,
            engine: 'mongodb',
        });
    } catch (error) {
        console.error('Error searching notes:', error);
        return res.status(500).json({ message: 'Internal Server Error in Searching Notes' });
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
        if (!existingNote) return res.status(404).json({ message: `Note with id:${req.params.id} Not Found` });

        res.status(200).json({ existingNote });
    } catch (error) {
        console.log("Error in Fetching this Note");
        res.status(500).json({ message: "Internal Server Error" });

    }
    
}

async function createNote(req, res) {
    let uploadedAttachments = [];
    try {
        const title = req.body.title?.trim();
        const content = req.body.content?.trim();
        const files = req.files || [];

        if (!title || !content) {
            return res.status(400).json({ message: "Title and content are required." });
        }

        if (files.length > MAX_NOTE_ATTACHMENTS) {
            return res.status(400).json({
                message: `You can attach up to ${MAX_NOTE_ATTACHMENTS} images per note.`,
            });
        }

        if (files.length > 0) {
            if (!isCloudinaryConfigured()) {
                return res.status(503).json({
                    message: "Cloudinary is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
                });
            }
            uploadedAttachments = await uploadNoteImages(files);
        }

        const newNote = new Note({
            title,
            content,
            user: req.user._id,
            attachments: uploadedAttachments,
        });

        const savedNote = await newNote.save();
        await indexNote(savedNote);
        res.status(201).json({ savedNote });
    } catch (error) {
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
    try {
        const existingNote = await Note.findOne({ _id: req.params.id, user: req.user._id });
        if (!existingNote) {
            return res.status(404).json({ message: "Note Not Found" });
        }

        const title = req.body.title !== undefined ? req.body.title.trim() : existingNote.title;
        const content = req.body.content !== undefined ? req.body.content.trim() : existingNote.content;

        if (!title || !content) {
            return res.status(400).json({ message: "Title and content cannot be empty." });
        }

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
            if (!isCloudinaryConfigured()) {
                return res.status(503).json({
                    message: "Cloudinary is not configured yet. Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET.",
                });
            }
            uploadedAttachments = await uploadNoteImages(files);
        }

        existingNote.title = title;
        existingNote.content = content;
        existingNote.attachments = [...keptAttachments, ...uploadedAttachments];

        const updatedNote = await existingNote.save();
        await indexNote(updatedNote);

        if (idsToRemove.size > 0) {
            await Promise.all(
                Array.from(idsToRemove).map((publicId) => deleteCloudinaryImage(publicId))
            );
        }

        res.status(200).json({ updatedNote });
    } catch (error) {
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

async function deleteNote(req, res) {
    try {
        const deletedNote = await Note.findOneAndDelete({ _id: req.params.id, user: req.user._id });
        if (!deletedNote) {
            return res.status(404).json({ message: "Note not found" });
        }

        if (deletedNote.attachments?.length > 0) {
            await Promise.all(
                deletedNote.attachments.map((att) => deleteCloudinaryImage(att.publicId))
            );
        }

        await removeNoteFromIndex(deletedNote._id);

        res.status(200).json({ deletedNote });
    } catch (error) {
        console.error("Unable to perform Deletion:", error);
        res.status(500).json({ message: "Internal Server Error" });
    }
    
}
export { getAllNotes, searchNotes, reindexUserNotes, getNoteById , createNote , updateNote ,deleteNote };
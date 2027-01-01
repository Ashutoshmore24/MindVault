import mongoose from 'mongoose';
import Note from '../models/Note.js';
import NoteChunk from '../models/NoteChunk.js';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  embed as defaultEmbed,
  isEmbeddingConfigured,
} from './embed.js';

export const DEFAULT_RAG_MIN_SCORE = 0.81;
export const DEFAULT_SMART_SEARCH_MIN_SCORE = 0.81;
export const DEFAULT_SMART_SEARCH_MAX_GAP = 0.03;
export const VECTOR_INDEX_NAME = process.env.RAG_VECTOR_INDEX?.trim() || 'vector_index';

export const VECTOR_INDEX_DEFINITION = {
  fields: [
    {
      type: 'vector',
      path: 'embedding',
      numDimensions: EMBEDDING_DIMENSIONS,
      similarity: 'cosine',
    },
    {
      type: 'filter',
      path: 'user',
    },
    {
      type: 'filter',
      path: 'model',
    },
  ],
};

export const getRagMinScore = () => {
  const raw = process.env.RAG_MIN_SCORE;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_RAG_MIN_SCORE;
  }
  const parsed = Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
    return DEFAULT_RAG_MIN_SCORE;
  }
  return parsed;
};

export const getSmartSearchMinScore = () => {
  const raw = process.env.SMART_SEARCH_MIN_SCORE;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_SMART_SEARCH_MIN_SCORE;
  }
  const parsed = Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(parsed) || parsed <= 0 || parsed > 1) {
    return DEFAULT_SMART_SEARCH_MIN_SCORE;
  }
  return parsed;
};

export const getSmartSearchMaxGap = () => {
  const raw = process.env.SMART_SEARCH_MAX_GAP;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_SMART_SEARCH_MAX_GAP;
  }
  const parsed = Number.parseFloat(String(raw).trim());
  if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1) {
    return DEFAULT_SMART_SEARCH_MAX_GAP;
  }
  return parsed;
};

const toObjectId = (userId) => {
  if (!userId) {
    throw new Error('Session user ID is required for vector search.');
  }
  if (userId instanceof mongoose.Types.ObjectId) {
    return userId;
  }
  if (mongoose.Types.ObjectId.isValid(userId)) {
    return new mongoose.Types.ObjectId(String(userId));
  }
  throw new Error('Invalid session user ID for vector search.');
};

/**
 * Runs MongoDB Atlas $vectorSearch over NoteChunk scoped strictly to `userId` and
 * the active `EMBEDDING_MODEL` so vectors from different models are never compared.
 */
export const searchNoteChunksByVector = async ({
  userId,
  query,
  queryVector: providedVector = null,
  inputType = 'query',
  limit = 5,
  numCandidates = 100,
  minScore = null,
  embedFn = defaultEmbed,
} = {}) => {
  const ownerId = toObjectId(userId);
  let queryVector = providedVector;

  if (!Array.isArray(queryVector)) {
    const trimmedQuery = String(query ?? '').trim();
    if (!trimmedQuery) return [];

    if (embedFn === defaultEmbed && !isEmbeddingConfigured()) {
      const err = new Error('Gemini API key is not configured (GEMINI_API_KEY).');
      err.statusCode = 503;
      throw err;
    }

    const [embedded] = await embedFn([trimmedQuery], inputType, {
      maxRetries: 0,
      waitForBudget: false,
    });
    queryVector = embedded;
  }

  if (!Array.isArray(queryVector) || queryVector.length !== EMBEDDING_DIMENSIONS) {
    const err = new Error('Invalid query embedding returned.');
    err.statusCode = 502;
    throw err;
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 5, 50));
  const safeCandidates = Math.max(safeLimit, Math.min(Number(numCandidates) || 100, 500));

  const rawHits = await NoteChunk.aggregate([
    {
      $vectorSearch: {
        index: process.env.RAG_VECTOR_INDEX?.trim() || 'vector_index',
        path: 'embedding',
        queryVector,
        numCandidates: safeCandidates,
        limit: safeLimit,
        filter: {
          user: ownerId,
          model: EMBEDDING_MODEL,
        },
      },
    },
    {
      $project: {
        user: 1,
        noteId: 1,
        chunkIndex: 1,
        model: 1,
        text: 1,
        score: { $meta: 'vectorSearchScore' },
      },
    },
  ]);

  // Defense-in-depth: verify ownership AND embedding model match even after $vectorSearch
  const ownerStr = ownerId.toString();
  return (Array.isArray(rawHits) ? rawHits : [])
    .filter((hit) => hit && String(hit.user) === ownerStr && hit.model === EMBEDDING_MODEL)
    .filter((hit) =>
      typeof minScore === 'number' ? Number(hit.score) >= minScore : true
    );
};

/**
 * Semantic note search for GET /api/notes/search?mode=smart.
 * Filters weak matches using both `SMART_SEARCH_MIN_SCORE` (default 0.81) and
 * `SMART_SEARCH_MAX_GAP` (default 0.03 from the top active result), chosen from
 * evaluation data on `mindvault_rag_dev`.
 */
export const smartSearchNotes = async ({
  userId,
  query,
  baseFilter = {},
  limit = 20,
  numCandidates = 100,
  minScore = getSmartSearchMinScore(),
  maxGap = getSmartSearchMaxGap(),
  embedFn = defaultEmbed,
} = {}) => {
  const ownerId = toObjectId(userId);
  const chunkLimit = Math.max(limit * 4, 25);

  const chunkHits = await searchNoteChunksByVector({
    userId: ownerId,
    query,
    inputType: 'search',
    limit: chunkLimit,
    numCandidates,
    minScore: null,
    embedFn,
  });

  if (chunkHits.length === 0) {
    return { notes: [], total: 0, engine: 'vector', minScore, maxGap };
  }

  // Dedupe chunks by noteId, keeping each note's highest-scoring chunk
  const bestByNoteId = new Map();
  for (const hit of chunkHits) {
    const key = String(hit.noteId);
    const existing = bestByNoteId.get(key);
    if (!existing || Number(hit.score) > Number(existing.score)) {
      bestByNoteId.set(key, hit);
    }
  }

  const noteIds = Array.from(bestByNoteId.keys())
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (noteIds.length === 0) {
    return { notes: [], total: 0, engine: 'vector', minScore, maxGap };
  }

  const noteQuery = {
    ...baseFilter,
    _id: { $in: noteIds },
    user: ownerId, // Always override with session owner
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
  };

  const matchedNotes = await Note.find(noteQuery)
    .select('title content tags isPinned summary attachments createdAt updatedAt')
    .lean();

  const sorted = matchedNotes
    .map((note) => {
      const hit = bestByNoteId.get(String(note._id));
      return {
        ...note,
        score: hit ? Number(hit.score) : 0,
      };
    })
    .sort((a, b) => b.score - a.score);

  const topScore = sorted[0]?.score ?? 0;
  const filtered = sorted
    .filter((note) => {
      if (typeof minScore === 'number' && note.score < minScore) return false;
      if (typeof maxGap === 'number' && topScore - note.score > maxGap) return false;
      return true;
    })
    .slice(0, limit);

  return {
    notes: filtered,
    total: filtered.length,
    engine: 'vector',
    minScore,
    maxGap,
  };
};

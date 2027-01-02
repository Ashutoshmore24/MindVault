import mongoose from 'mongoose';
import Note from '../models/Note.js';

export const DEFAULT_ATLAS_SEARCH_INDEX = 'notes_search_index';

export const getAtlasSearchIndexName = () =>
  process.env.ATLAS_SEARCH_INDEX?.trim() || DEFAULT_ATLAS_SEARCH_INDEX;

export const isAtlasSearchEnabled = () =>
  process.env.ATLAS_SEARCH_ENABLED !== 'false';

/**
 * MongoDB Atlas Search index definition for the `notes` collection.
 * Maps `tags` as both `string` (fuzzy full-text) and `token` (exact `equals` filter).
 * Uses `dynamic: false` to keep index footprint small.
 */
export const NOTES_SEARCH_INDEX_DEFINITION = {
  mappings: {
    dynamic: false,
    fields: {
      user: { type: 'objectId' },
      isDeleted: { type: 'boolean' },
      isArchived: { type: 'boolean' },
      isPinned: { type: 'boolean' },
      tags: [
        { type: 'string', analyzer: 'lucene.standard' },
        { type: 'token', normalizer: 'lowercase' },
      ],
      title: { type: 'string', analyzer: 'lucene.standard' },
      content: { type: 'string', analyzer: 'lucene.standard' },
    },
  },
};

const toObjectId = (id) => {
  if (id instanceof mongoose.Types.ObjectId) return id;
  if (typeof id === 'string' && mongoose.Types.ObjectId.isValid(id)) {
    return new mongoose.Types.ObjectId(id);
  }
  throw new Error('Invalid owner userId for Atlas Search query');
};

const SEARCH_STOP_WORDS = new Set([
  'a', 'an', 'the', 'is', 'are', 'was', 'were', 'be', 'been', 'being',
  'i', 'me', 'my', 'mine', 'we', 'our', 'you', 'your', 'it', 'its',
  'do', 'does', 'did', 'can', 'could', 'will', 'would', 'should', 'may',
  'to', 'of', 'in', 'on', 'at', 'by', 'for', 'with', 'from', 'into', 'about',
  'and', 'or', 'if', 'as', 'that', 'this', 'these', 'those',
  'how', 'what', 'when', 'where', 'which', 'who', 'why', 'get', 'got',
]);

/**
 * Splits a query into search terms, dropping filler stopwords only when at least
 * one meaningful term remains. Keeps hyphenated/code tokens intact for exact boost.
 */
const extractMeaningfulQuery = (query = '') => {
  const words = String(query)
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  if (words.length <= 1) return words.join(' ').trim();
  const filtered = words.filter((w) => w.length >= 2 && !SEARCH_STOP_WORDS.has(w));
  return (filtered.length > 0 ? filtered : words).join(' ').trim();
};

/**
 * Builds conservative fuzzy options to prevent short/numeric/code queries from
 * matching unrelated words:
 * - Contains digits (IDs, codes, years) or max token length <= 2: exact only
 * - 3–5 chars: maxEdits 1, prefixLength 1
 * - 6–7 chars: maxEdits 1, prefixLength 2
 * - 8+ chars (single word only): maxEdits 2, prefixLength 2
 */
export const buildFuzzyOptions = (query = '') => {
  const trimmed = String(query).trim();
  if (!trimmed || /\d/.test(trimmed)) return null;

  const tokens = trimmed
    .split(/[\s-]+/)
    .filter(Boolean);
  if (tokens.length === 0) return null;

  const maxLen = Math.max(...tokens.map((t) => t.length));
  if (maxLen <= 2) return null;

  if (tokens.length === 1 && maxLen >= 8) {
    return {
      maxEdits: 2,
      prefixLength: 2,
      maxExpansions: 50,
    };
  }

  return {
    maxEdits: 1,
    prefixLength: maxLen <= 5 ? 1 : 2,
    maxExpansions: 50,
  };
};

export const buildAtlasSearchPipeline = ({
  userId,
  query,
  tag = '',
  summarizedOnly = false,
  pinnedOnly = false,
  imagesOnly = false,
  limit = 100,
  indexName = getAtlasSearchIndexName(),
}) => {
  const ownerObjectId = toObjectId(userId);
  const trimmedQuery = String(query || '').trim();
  const meaningfulQuery = extractMeaningfulQuery(trimmedQuery) || trimmedQuery;
  const normalizedTag = typeof tag === 'string' ? tag.trim().toLowerCase() : '';
  const fuzzy = buildFuzzyOptions(meaningfulQuery);
  const isHyphenatedCode = /^\S+-\S+$/.test(trimmedQuery);

  const filter = [{ equals: { path: 'user', value: ownerObjectId } }];
  if (normalizedTag) {
    filter.push({ equals: { path: 'tags', value: normalizedTag } });
  }
  if (pinnedOnly) {
    filter.push({ equals: { path: 'isPinned', value: true } });
  }

  // `mustNot` matches both `false` and missing/undefined legacy fields
  const mustNot = [
    { equals: { path: 'isDeleted', value: true } },
    { equals: { path: 'isArchived', value: true } },
  ];

  const textClause = (path, boostValue, queryText = meaningfulQuery, useFuzzy = true) => {
    const clause = {
      text: {
        query: queryText,
        path,
        ...(boostValue !== 1 ? { score: { boost: { value: boostValue } } } : {}),
      },
    };
    if (useFuzzy && fuzzy) {
      clause.text.fuzzy = fuzzy;
    }
    return clause;
  };

  const should = isHyphenatedCode
    ? [
        { phrase: { query: trimmedQuery, path: 'title', score: { boost: { value: 6 } } } },
        { phrase: { query: trimmedQuery, path: 'content', score: { boost: { value: 4 } } } },
        textClause('tags', 2, trimmedQuery, false),
      ]
    : [
        // Exact non-fuzzy boost rewards literal hits over fuzzy approximations
        textClause('title', 5, trimmedQuery, false),
        textClause('tags', 4, trimmedQuery, false),
        textClause('content', 2, trimmedQuery, false),
        // Fuzzy recall over meaningful terms (stopwords dropped for multi-word queries)
        ...(fuzzy
          ? [
              textClause('title', 3, meaningfulQuery, true),
              textClause('tags', 2, meaningfulQuery, true),
              textClause('content', 1, meaningfulQuery, true),
            ]
          : []),
      ];

  const compound = {
    filter,
    mustNot,
    should,
    minimumShouldMatch: 1,
  };

  // Defense-in-depth post-filter guarantees owner, active status, and non-indexed field filters
  const postMatch = {
    user: ownerObjectId,
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
  };
  if (normalizedTag) {
    postMatch.tags = normalizedTag;
  }
  if (pinnedOnly) {
    postMatch.isPinned = true;
  }
  if (summarizedOnly) {
    postMatch.summary = { $exists: true, $nin: ['', null] };
  }
  if (imagesOnly) {
    postMatch['attachments.0'] = { $exists: true };
  }

  const safeLimit = Math.max(1, Math.min(Number(limit) || 100, 200));

  return [
    {
      $search: {
        index: indexName,
        compound,
      },
    },
    { $match: postMatch },
    { $limit: safeLimit },
    {
      $project: {
        user: 1,
        title: 1,
        content: 1,
        tags: 1,
        isPinned: 1,
        summary: 1,
        attachments: 1,
        createdAt: 1,
        updatedAt: 1,
        score: { $meta: 'searchScore' },
      },
    },
  ];
};

export const searchNotesInAtlas = async ({
  userId,
  query,
  tag = '',
  summarizedOnly = false,
  pinnedOnly = false,
  imagesOnly = false,
  limit = 100,
}) => {
  const ownerIdStr = String(userId);
  const pipeline = buildAtlasSearchPipeline({
    userId,
    query,
    tag,
    summarizedOnly,
    pinnedOnly,
    imagesOnly,
    limit,
  });

  const docs = await Note.aggregate(pipeline);
  const safeDocs = (Array.isArray(docs) ? docs : []).filter(
    (doc) => !doc.user || String(doc.user) === ownerIdStr
  );

  return {
    notes: safeDocs,
    total: safeDocs.length,
  };
};

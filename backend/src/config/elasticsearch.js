import { Client } from '@elastic/elasticsearch';
import dotenv from 'dotenv';
import Note from '../models/Note.js';

dotenv.config();

const DEFAULT_INDEX = 'mindvault-notes';
const SEARCH_SOURCE_FIELDS = [
  'title',
  'content',
  'tags',
  'isPinned',
  'hasSummary',
  'coverUrl',
  'attachmentCount',
  'createdAt',
  'updatedAt',
];

const NOTES_MAPPING_PROPERTIES = {
  userId: { type: 'keyword' },
  isDeleted: { type: 'boolean' },
  isArchived: { type: 'boolean' },
  isPinned: { type: 'boolean' },
  hasSummary: { type: 'boolean' },
  title: { type: 'text' },
  content: { type: 'text' },
  tags: {
    type: 'text',
    fields: {
      keyword: { type: 'keyword' },
    },
  },
  coverUrl: { type: 'keyword', index: false },
  attachmentCount: { type: 'integer', index: false },
  createdAt: { type: 'date' },
  updatedAt: { type: 'date' },
};

let cachedClient = null;
let indexReady = false;
let mappingNeedsTagsReindex = false;

export const getNotesIndexName = () => process.env.ELASTICSEARCH_INDEX || DEFAULT_INDEX;

export const isElasticsearchConfigured = () => Boolean(process.env.ELASTICSEARCH_NODE?.trim());

export const getElasticsearchClient = () => {
  if (!isElasticsearchConfigured()) return null;
  if (cachedClient) return cachedClient;

  const node = process.env.ELASTICSEARCH_NODE.trim();
  const options = { node };

  if (process.env.ELASTICSEARCH_API_KEY?.trim()) {
    options.auth = { apiKey: process.env.ELASTICSEARCH_API_KEY.trim() };
  } else if (
    process.env.ELASTICSEARCH_USERNAME?.trim() &&
    process.env.ELASTICSEARCH_PASSWORD
  ) {
    options.auth = {
      username: process.env.ELASTICSEARCH_USERNAME.trim(),
      password: process.env.ELASTICSEARCH_PASSWORD,
    };
  }

  cachedClient = new Client(options);
  return cachedClient;
};

export const ensureNotesIndex = async () => {
  const client = getElasticsearchClient();
  if (!client) return false;
  if (indexReady) return true;

  const index = getNotesIndexName();
  const exists = await client.indices.exists({ index });

  if (!exists) {
    await client.indices.create({
      index,
      settings: {
        number_of_shards: 1,
        refresh_interval: '1s',
      },
      mappings: {
        properties: NOTES_MAPPING_PROPERTIES,
      },
    });
  } else {
    // Check whether existing index mapping already includes the tags field
    try {
      const mappingRes = await client.indices.getMapping({ index });
      const props = mappingRes?.[index]?.mappings?.properties || {};
      if (!props.tags) {
        mappingNeedsTagsReindex = true;
      }
    } catch {
      // Proceed with additive putMapping regardless
    }

    // Keep existing index mapping additive and up to date (zero downtime)
    try {
      await client.indices.putMapping({
        index,
        properties: NOTES_MAPPING_PROPERTIES,
      });
    } catch (error) {
      console.warn('Elasticsearch mapping update skipped:', error.message);
    }
  }

  indexReady = true;
  return true;
};

const toDocument = (note) => ({
  userId: note.user ? note.user.toString() : '',
  isDeleted: Boolean(note.isDeleted),
  isArchived: Boolean(note.isArchived),
  isPinned: Boolean(note.isPinned),
  hasSummary: Boolean(note.summary),
  title: note.title || '',
  content: note.content || '',
  tags: Array.isArray(note.tags) ? note.tags : [],
  coverUrl: note.attachments?.[0]?.url || '',
  attachmentCount: note.attachments?.length || 0,
  createdAt: note.createdAt,
  updatedAt: note.updatedAt,
});

export const indexNote = async (note) => {
  const client = getElasticsearchClient();
  if (!client || !note?._id || !note?.user) return;
  if (note.isDeleted || note.isArchived) {
    await removeNoteFromIndex(note._id);
    return;
  }

  try {
    await ensureNotesIndex();
    await client.index({
      index: getNotesIndexName(),
      id: note._id.toString(),
      document: toDocument(note),
    });
  } catch (error) {
    console.error(`Failed to index note (${note._id}) in Elasticsearch:`, error.message);
  }
};

export const removeNoteFromIndex = async (noteId) => {
  const client = getElasticsearchClient();
  if (!client || !noteId) return;

  try {
    await ensureNotesIndex();
    await client.delete({
      index: getNotesIndexName(),
      id: noteId.toString(),
    });
  } catch (error) {
    if (error.meta?.statusCode === 404) return;
    console.error(`Failed to remove note (${noteId}) from Elasticsearch:`, error.message);
  }
};

const bulkIndexNotes = async (notes, { refresh = false } = {}) => {
  const client = getElasticsearchClient();
  const indexableNotes = notes.filter(
    (note) => note?._id && note?.user && !note.isDeleted && !note.isArchived
  );
  if (!client || !indexableNotes.length) return 0;

  await ensureNotesIndex();
  const index = getNotesIndexName();
  const operations = indexableNotes.flatMap((note) => [
    { index: { _index: index, _id: note._id.toString() } },
    toDocument(note),
  ]);

  const result = await client.bulk({ refresh, operations });
  if (result.errors) {
    const failedCount = result.items.filter((item) => item.index?.error).length;
    console.warn(`Elasticsearch bulk index completed with ${failedCount} error(s).`);
  }
  return indexableNotes.length;
};

const NOTE_SELECT_FIELDS =
  'user title content tags isPinned isArchived isDeleted summary attachments createdAt updatedAt';

export const reindexAllNotes = async ({ force = true } = {}) => {
  if (!isElasticsearchConfigured()) return 0;

  await ensureNotesIndex();
  const client = getElasticsearchClient();
  const activeQuery = {
    user: { $exists: true, $ne: null },
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
  };

  if (!force && !mappingNeedsTagsReindex) {
    const [mongoCount, esCountRes] = await Promise.all([
      Note.countDocuments(activeQuery),
      client.count({
        index: getNotesIndexName(),
        query: { term: { isDeleted: false } },
      }),
    ]);

    if (esCountRes.count === mongoCount && mongoCount > 0) {
      return 0;
    }
  }

  const notes = await Note.find(activeQuery).select(NOTE_SELECT_FIELDS).lean();
  const indexed = await bulkIndexNotes(notes, { refresh: force || mappingNeedsTagsReindex });
  mappingNeedsTagsReindex = false;
  return indexed;
};

export const reindexNotesForUser = async (userId) => {
  if (!isElasticsearchConfigured()) return 0;
  const notes = await Note.find({
    user: userId,
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
  })
    .select(NOTE_SELECT_FIELDS)
    .lean();
  return bulkIndexNotes(notes, { refresh: true });
};

/**
 * Fast single-round-trip Elasticsearch search using cached bool filters
 * and a restricted _source payload so callers skip an extra MongoDB fetch.
 */
export const searchNotesInElasticsearch = async ({
  userId,
  query,
  tag = '',
  summarizedOnly = false,
  pinnedOnly = false,
  imagesOnly = false,
  limit = 50,
}) => {
  const client = getElasticsearchClient();
  if (!client) return null;

  await ensureNotesIndex();
  const filters = [
    { term: { userId: userId.toString() } },
    { term: { isDeleted: false } },
  ];
  if (tag) {
    filters.push({ term: { 'tags.keyword': tag } });
  }
  if (summarizedOnly) {
    filters.push({ term: { hasSummary: true } });
  }
  if (pinnedOnly) {
    filters.push({ term: { isPinned: true } });
  }
  if (imagesOnly) {
    filters.push({ range: { attachmentCount: { gt: 0 } } });
  }

  const response = await client.search({
    index: getNotesIndexName(),
    size: limit,
    _source: SEARCH_SOURCE_FIELDS,
    query: {
      bool: {
        filter: filters,
        must_not: [{ term: { isArchived: true } }],
        must: [
          {
            multi_match: {
              query,
              fields: ['title^3', 'tags^2', 'content'],
              fuzziness: 'AUTO',
              prefix_length: 1,
              max_expansions: 30,
            },
          },
        ],
      },
    },
  });

  const hits = response.hits?.hits || [];
  const total =
    typeof response.hits?.total === 'number'
      ? response.hits.total
      : response.hits?.total?.value ?? hits.length;

  const notes = hits.map((hit) => {
    const src = hit._source || {};
    return {
      _id: hit._id,
      title: src.title || '',
      content: src.content || '',
      tags: Array.isArray(src.tags) ? src.tags : [],
      isPinned: Boolean(src.isPinned),
      hasSummary: Boolean(src.hasSummary),
      coverUrl: src.coverUrl || '',
      attachmentCount: src.attachmentCount || 0,
      createdAt: src.createdAt,
      updatedAt: src.updatedAt,
    };
  });

  return {
    ids: hits.map((hit) => hit._id),
    notes,
    total,
  };
};

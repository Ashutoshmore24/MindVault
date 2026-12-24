import { Client } from '@elastic/elasticsearch';
import dotenv from 'dotenv';
import Note from '../models/Note.js';

dotenv.config();

const DEFAULT_INDEX = 'mindvault-notes';

let cachedClient = null;
let indexReady = false;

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
      mappings: {
        properties: {
          userId: { type: 'keyword' },
          title: { type: 'text' },
          content: { type: 'text' },
          createdAt: { type: 'date' },
          updatedAt: { type: 'date' },
        },
      },
    });
  }

  indexReady = true;
  return true;
};

const toDocument = (note) => ({
  userId: note.user ? note.user.toString() : '',
  title: note.title || '',
  content: note.content || '',
  createdAt: note.createdAt,
  updatedAt: note.updatedAt,
});

export const indexNote = async (note) => {
  const client = getElasticsearchClient();
  if (!client || !note?._id || !note?.user) return;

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

const bulkIndexNotes = async (notes) => {
  const client = getElasticsearchClient();
  const indexableNotes = notes.filter((note) => note?._id && note?.user);
  if (!client || !indexableNotes.length) return 0;

  await ensureNotesIndex();
  const index = getNotesIndexName();
  const operations = indexableNotes.flatMap((note) => [
    { index: { _index: index, _id: note._id.toString() } },
    toDocument(note),
  ]);

  const result = await client.bulk({ refresh: true, operations });
  if (result.errors) {
    const failedCount = result.items.filter((item) => item.index?.error).length;
    console.warn(`Elasticsearch bulk index completed with ${failedCount} error(s).`);
  }
  return indexableNotes.length;
};

export const reindexAllNotes = async () => {
  if (!isElasticsearchConfigured()) return 0;
  const notes = await Note.find({ user: { $exists: true, $ne: null } }).select(
    'user title content createdAt updatedAt'
  );
  return bulkIndexNotes(notes);
};

export const reindexNotesForUser = async (userId) => {
  if (!isElasticsearchConfigured()) return 0;
  const notes = await Note.find({ user: userId }).select('user title content createdAt updatedAt');
  return bulkIndexNotes(notes);
};

export const searchNotesInElasticsearch = async ({ userId, query, limit = 100 }) => {
  const client = getElasticsearchClient();
  if (!client) return null;

  await ensureNotesIndex();
  const response = await client.search({
    index: getNotesIndexName(),
    size: limit,
    _source: false,
    query: {
      bool: {
        filter: [{ term: { userId: userId.toString() } }],
        must: [
          {
            multi_match: {
              query,
              fields: ['title^3', 'content'],
              fuzziness: 'AUTO',
              prefix_length: 1,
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

  return {
    ids: hits.map((hit) => hit._id),
    total,
  };
};

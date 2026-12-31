import { describe, it, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
delete process.env.ELASTICSEARCH_NODE;

const { default: Note } = await import('../src/models/Note.js');
const { default: NoteChunk } = await import('../src/models/NoteChunk.js');
const { EMBEDDING_DIMENSIONS, EMBEDDING_MODEL } = await import('../src/utils/embed.js');
const {
  DEFAULT_RAG_MIN_SCORE,
  VECTOR_INDEX_DEFINITION,
  getRagMinScore,
  searchNoteChunksByVector,
  smartSearchNotes,
} = await import('../src/utils/vectorSearch.js');
const { searchNotes } = await import('../src/controllers/notes.controller.js');
delete process.env.ELASTICSEARCH_NODE;

const USER_A = new mongoose.Types.ObjectId('64d00000000000000000000a');
const USER_B = new mongoose.Types.ObjectId('64d00000000000000000000b');
const NOTE_A = new mongoose.Types.ObjectId('64d000000000000000000101');
const NOTE_B = new mongoose.Types.ObjectId('64d000000000000000000202');
const vec = (v = 0.1) => Array(EMBEDDING_DIMENSIONS).fill(v);

const makeRes = () => ({
  statusCode: 200,
  body: undefined,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(payload) {
    this.body = payload;
    return this;
  },
});

const makeChain = (val) => {
  const chain = {
    select: () => chain,
    sort: () => chain,
    collation: () => chain,
    lean: async () => val,
    then: (onFulfilled, onRejected) => Promise.resolve(val).then(onFulfilled, onRejected),
  };
  return chain;
};

beforeEach(() => {
  delete process.env.ELASTICSEARCH_NODE;
  delete process.env.RAG_MIN_SCORE;
});

afterEach(() => {
  mock.restoreAll();
  delete process.env.ELASTICSEARCH_NODE;
  delete process.env.RAG_MIN_SCORE;
});

describe('Phase 2 — Vector Search & Smart Search', () => {
  it('defines 512-dim cosine vector index with user and model filter fields', () => {
    assert.deepEqual(VECTOR_INDEX_DEFINITION.fields, [
      {
        type: 'vector',
        path: 'embedding',
        numDimensions: 512,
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
    ]);
  });

  it('getRagMinScore defaults to 0.81 and honours env override', () => {
    assert.equal(DEFAULT_RAG_MIN_SCORE, 0.81);
    assert.equal(getRagMinScore(), 0.81);

    process.env.RAG_MIN_SCORE = '0.72';
    assert.equal(getRagMinScore(), 0.72);

    process.env.RAG_MIN_SCORE = 'invalid';
    assert.equal(getRagMinScore(), 0.81);

    process.env.RAG_MIN_SCORE = '1.5';
    assert.equal(getRagMinScore(), 0.81);
  });

  it('searchNoteChunksByVector filters by session user and model and defends against leaked/mismatched hits', async () => {
    let seenPipeline = null;
    mock.method(NoteChunk, 'aggregate', async (pipeline) => {
      seenPipeline = pipeline;
      // Simulate a hypothetical leak returning User B and an old-model chunk
      return [
        { user: USER_A, noteId: NOTE_A, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'User A note', score: 0.55 },
        { user: USER_A, noteId: NOTE_A, chunkIndex: 1, model: 'old-embedding-model', text: 'Wrong model', score: 0.98 },
        { user: USER_B, noteId: NOTE_B, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'User B secret', score: 0.99 },
      ];
    });

    const hits = await searchNoteChunksByVector({
      userId: USER_A,
      query: 'test',
      minScore: null,
      embedFn: async () => [vec()],
    });

    assert.equal(seenPipeline[0].$vectorSearch.filter.user.toString(), USER_A.toString());
    assert.equal(seenPipeline[0].$vectorSearch.filter.model, EMBEDDING_MODEL);
    // Defense-in-depth drops both User B's chunk and old-model vectors
    assert.equal(hits.length, 1);
    assert.equal(String(hits[0].user), String(USER_A));
    assert.equal(hits[0].model, EMBEDDING_MODEL);
    // Smart search (minScore: null) keeps low-scoring hits (0.55 < 0.81)
    assert.equal(hits[0].score, 0.55);
  });

  it('applies minScore only when explicitly passed (Ask path)', async () => {
    mock.method(NoteChunk, 'aggregate', async () => [
      { user: USER_A, noteId: NOTE_A, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Relevant', score: 0.85 },
      { user: USER_A, noteId: NOTE_A, chunkIndex: 1, model: EMBEDDING_MODEL, text: 'Too weak', score: 0.77 },
    ]);

    const filtered = await searchNoteChunksByVector({
      userId: USER_A,
      query: 'test',
      minScore: 0.81,
      embedFn: async () => [vec()],
    });
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].text, 'Relevant');
  });

  it('smartSearchNotes enforces session owner on Note.find even if baseFilter tries to spoof user', async () => {
    mock.method(NoteChunk, 'aggregate', async () => [
      { user: USER_A, noteId: NOTE_A, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Chunk A', score: 0.5 },
    ]);
    let seenQuery = null;
    mock.method(Note, 'find', (q) => {
      seenQuery = q;
      return makeChain([{ _id: NOTE_A, title: 'Owned A', content: 'Body A', tags: ['ok'] }]);
    });

    const result = await smartSearchNotes({
      userId: USER_A,
      query: 'hello',
      baseFilter: { user: USER_B, tags: 'ok' },
      embedFn: async (_texts, inputType) => {
        assert.equal(inputType, 'search');
        return [vec()];
      },
    });

    assert.equal(seenQuery.user.toString(), USER_A.toString());
    assert.equal(seenQuery.tags, 'ok');
    assert.equal(result.engine, 'vector');
    assert.equal(result.notes.length, 1);
  });

  it('searchNotes (mode=smart) ignores spoofed query.user/userId and falls back cleanly on embedding/Atlas failure', async () => {
    process.env.GEMINI_API_KEY = 'test-key';
    let refunded = false;
    mock.method(mongoose.connection, 'collection', () => ({
      createIndex: async () => {},
      findOneAndUpdate: async (_filter, pipeline) => {
        const tokenId = pipeline[1].$set.events.$cond.then.$concatArrays[1][0].id;
        return { value: { events: [{ id: tokenId, at: new Date() }] } };
      },
      updateOne: async () => {
        refunded = true;
        return {};
      },
    }));

    let seenVectorFilterUser = null;
    mock.method(NoteChunk, 'aggregate', async (pipeline) => {
      seenVectorFilterUser = pipeline[0].$vectorSearch.filter.user;
      throw new Error('Atlas vector index unavailable');
    });
    let seenFallbackUser = null;
    mock.method(Note, 'find', (q) => {
      seenFallbackUser = q.user;
      return makeChain([{ _id: NOTE_A, title: 'Fallback match', content: 'plan', tags: [] }]);
    });

    const res = makeRes();
    await searchNotes(
      {
        user: { _id: USER_A },
        query: { q: 'plan', mode: 'smart', user: USER_B.toString(), userId: USER_B.toString() },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.engine, 'mongodb');
    assert.equal(res.body.fallback, true);
    assert.equal(refunded, true);
    assert.equal(res.body.notes.length, 1);
    assert.equal(String(seenFallbackUser), String(USER_A));
    if (seenVectorFilterUser) {
      assert.equal(String(seenVectorFilterUser), String(USER_A));
    }
  });
});

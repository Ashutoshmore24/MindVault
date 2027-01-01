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
  DEFAULT_SMART_SEARCH_MIN_SCORE,
  DEFAULT_SMART_SEARCH_MAX_GAP,
  VECTOR_INDEX_DEFINITION,
  getRagMinScore,
  getSmartSearchMinScore,
  getSmartSearchMaxGap,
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
  delete process.env.SMART_SEARCH_MIN_SCORE;
  delete process.env.SMART_SEARCH_MAX_GAP;
});

afterEach(() => {
  mock.restoreAll();
  delete process.env.ELASTICSEARCH_NODE;
  delete process.env.RAG_MIN_SCORE;
  delete process.env.SMART_SEARCH_MIN_SCORE;
  delete process.env.SMART_SEARCH_MAX_GAP;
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
      { user: USER_A, noteId: NOTE_A, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Chunk A', score: 0.87 },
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

  it('smartSearchNotes applies minScore (0.81) and maxGap (0.03) from the top active note', async () => {
    assert.equal(DEFAULT_SMART_SEARCH_MIN_SCORE, 0.81);
    assert.equal(DEFAULT_SMART_SEARCH_MAX_GAP, 0.03);
    assert.equal(getSmartSearchMinScore(), 0.81);
    assert.equal(getSmartSearchMaxGap(), 0.03);

    process.env.SMART_SEARCH_MIN_SCORE = '0.84';
    process.env.SMART_SEARCH_MAX_GAP = '0.02';
    assert.equal(getSmartSearchMinScore(), 0.84);
    assert.equal(getSmartSearchMaxGap(), 0.02);
    delete process.env.SMART_SEARCH_MIN_SCORE;
    delete process.env.SMART_SEARCH_MAX_GAP;

    const noteTop = new mongoose.Types.ObjectId('64d000000000000000000301');
    const noteNear = new mongoose.Types.ObjectId('64d000000000000000000302');
    const noteFar = new mongoose.Types.ObjectId('64d000000000000000000303');
    const noteWeak = new mongoose.Types.ObjectId('64d000000000000000000304');
    const noteStale = new mongoose.Types.ObjectId('64d000000000000000000305');

    mock.method(NoteChunk, 'aggregate', async () => [
      { user: USER_A, noteId: noteStale, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Archived', score: 0.99 },
      { user: USER_A, noteId: noteTop, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Top', score: 0.88 },
      { user: USER_A, noteId: noteNear, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Near', score: 0.855 },
      { user: USER_A, noteId: noteFar, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Far', score: 0.84 }, // gap 0.04 > 0.03
      { user: USER_A, noteId: noteWeak, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Weak', score: 0.79 }, // < 0.81
    ]);
    mock.method(Note, 'find', () =>
      makeChain([
        { _id: noteTop, title: 'Top Active', content: '', tags: [] },
        { _id: noteNear, title: 'Near Active', content: '', tags: [] },
        { _id: noteFar, title: 'Far Active', content: '', tags: [] },
        { _id: noteWeak, title: 'Weak Active', content: '', tags: [] },
      ])
    );

    const res = await smartSearchNotes({
      userId: USER_A,
      query: 'test',
      embedFn: async () => [vec()],
    });
    assert.deepEqual(res.notes.map((n) => n.title), ['Top Active', 'Near Active']);

    // Returns empty array when nothing clears minScore
    mock.restoreAll();
    mock.method(NoteChunk, 'aggregate', async () => [
      { user: USER_A, noteId: noteWeak, chunkIndex: 0, model: EMBEDDING_MODEL, text: 'Weak', score: 0.79 },
    ]);
    mock.method(Note, 'find', () => makeChain([{ _id: noteWeak, title: 'Weak', content: '', tags: [] }]));
    const emptyRes = await smartSearchNotes({
      userId: USER_A,
      query: 'unrelated',
      embedFn: async () => [vec()],
    });
    assert.equal(emptyRes.notes.length, 0);
    assert.equal(emptyRes.engine, 'vector');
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

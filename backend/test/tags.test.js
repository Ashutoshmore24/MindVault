import { describe, it, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

// Force MongoDB path in controller tests (prevent live Elastic Cloud calls from local .env)
delete process.env.ELASTICSEARCH_NODE;

const { default: Note } = await import('../src/models/Note.js');
const { default: NoteChunk } = await import('../src/models/NoteChunk.js');
const { default: RagSyncJob } = await import('../src/models/RagSyncJob.js');
const {
  MAX_TAGS_PER_NOTE,
  MAX_TAG_LENGTH,
  validateTags,
  normalizeTagFilter,
  areTagListsEqual,
} = await import('../src/utils/tags.js');
const {
  getAllNotes,
  getUserTags,
  getNoteById,
  searchNotes,
  createNote,
  updateNote,
  toggleArchiveNote,
  togglePinNote,
  deleteNote,
  restoreNote,
  permanentDeleteNote,
  emptyTrash,
} = await import('../src/controllers/notes.controller.js');
const { exportUserData } = await import('../src/controllers/auth.controller.js');
const es = await import('../src/config/elasticsearch.js');
// Prevent live Elastic Cloud calls from local backend/.env during tests
delete process.env.ELASTICSEARCH_NODE;

const USER_A = new mongoose.Types.ObjectId('64b00000000000000000000a');
const USER_B = new mongoose.Types.ObjectId('64b00000000000000000000b');
const NOTE_ID = new mongoose.Types.ObjectId('64b000000000000000000101');

const makeRes = () => {
  const res = {
    statusCode: 200,
    headers: {},
    body: undefined,
    setHeader(key, val) {
      this.headers[key] = val;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
    send(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

const makeChainableQuery = (resolvedValue) => {
  const chain = {
    sort() {
      return chain;
    },
    skip() {
      return chain;
    },
    limit() {
      return chain;
    },
    select() {
      return chain;
    },
    lean: async () => resolvedValue,
    then(onFulfilled, onRejected) {
      return Promise.resolve(resolvedValue).then(onFulfilled, onRejected);
    },
  };
  return chain;
};

beforeEach(() => {
  process.env.NODE_ENV = 'test';
  delete process.env.ELASTICSEARCH_NODE;
  mock.method(NoteChunk, 'deleteMany', async () => ({}));
  mock.method(RagSyncJob, 'deleteOne', async () => ({}));
  mock.method(RagSyncJob, 'findOneAndUpdate', async () => ({}));
});

afterEach(() => {
  mock.restoreAll();
  delete process.env.ELASTICSEARCH_NODE;
});

describe('Tag validation helper (validateTags / normalizeTagFilter)', () => {
  it('handles omitted, null, and empty values safely', () => {
    assert.deepEqual(validateTags(undefined), { valid: true, provided: false, tags: [] });
    assert.deepEqual(validateTags(null), { valid: true, provided: true, tags: [] });
    assert.deepEqual(validateTags(''), { valid: true, provided: true, tags: [] });
    assert.deepEqual(validateTags([]), { valid: true, provided: true, tags: [] });
  });

  it('trims, lowercases, and parses JSON array strings (FormData)', () => {
    const res = validateTags(['  Work ', 'IDEAS', 'React-19']);
    assert.deepEqual(res, {
      valid: true,
      provided: true,
      tags: ['work', 'ideas', 'react-19'],
    });

    const jsonRes = validateTags(JSON.stringify(['Study', '  Plan  ']));
    assert.deepEqual(jsonRes, {
      valid: true,
      provided: true,
      tags: ['study', 'plan'],
    });
  });

  it('enforces max 5 tags per note', () => {
    const fiveTags = Array.from({ length: MAX_TAGS_PER_NOTE }, (_, i) => `tag${i}`);
    assert.equal(validateTags(fiveTags).valid, true);

    const sixTags = [...fiveTags, 'extra'];
    const res = validateTags(sixTags);
    assert.equal(res.valid, false);
    assert.match(res.error, /up to 5 tags/i);
  });

  it('enforces max 20 characters per tag', () => {
    const exact = 'a'.repeat(MAX_TAG_LENGTH);
    assert.equal(validateTags([exact]).valid, true);

    const tooLong = 'a'.repeat(MAX_TAG_LENGTH + 1);
    const res = validateTags([tooLong]);
    assert.equal(res.valid, false);
    assert.match(res.error, /20 characters/i);
  });

  it('rejects duplicate tags case-insensitively', () => {
    const res = validateTags(['Work', 'work']);
    assert.equal(res.valid, false);
    assert.match(res.error, /duplicate/i);
  });

  it('rejects invalid types, invalid JSON, and blank tags', () => {
    assert.equal(validateTags(['   ']).valid, false);
    assert.equal(validateTags([123]).valid, false);
    assert.equal(validateTags({ tag: 'work' }).valid, false);
    assert.equal(validateTags('not-json').valid, false);
    assert.equal(validateTags('{"a":1}').valid, false);
  });

  it('normalizes tag query filters and detects tag list changes', () => {
    assert.equal(normalizeTagFilter('  React  '), 'react');
    assert.equal(normalizeTagFilter(''), '');
    assert.equal(normalizeTagFilter('x'.repeat(MAX_TAG_LENGTH + 1)), '');
    assert.equal(normalizeTagFilter(undefined), '');
    assert.equal(areTagListsEqual(['a', 'b'], ['a', 'b']), true);
    assert.equal(areTagListsEqual(['a'], ['b']), false);
  });

  it('defaults tags to [] on legacy Mongoose documents without tags', () => {
    const legacy = new Note({ title: 'Legacy', content: 'Old note', user: USER_A });
    assert.deepEqual(legacy.tags, []);
  });
});

describe('Notes controller validation & CRUD with tags', () => {
  it('createNote stores normalized lowercase tags for the authenticated user', async () => {
    let savedDoc = null;
    mock.method(Note.prototype, 'save', async function saveStub() {
      savedDoc = this;
      return this;
    });

    const req = {
      user: { _id: USER_A },
      body: { title: 'Sprint', content: 'Plan details', tags: ['  Work', 'Backend '] },
      files: [],
    };
    const res = makeRes();

    await createNote(req, res);

    assert.equal(res.statusCode, 201);
    assert.equal(savedDoc.user.toString(), USER_A.toString());
    assert.deepEqual(savedDoc.tags, ['work', 'backend']);
  });

  it('createNote rejects invalid tags with 400 and never saves', async () => {
    const saveMock = mock.method(Note.prototype, 'save', async function saveStub() {
      return this;
    });

    const cases = [
      ['t1', 't2', 't3', 't4', 't5', 't6'],
      ['a'.repeat(21)],
      ['Idea', 'idea'],
    ];

    for (const tags of cases) {
      const res = makeRes();
      await createNote(
        { user: { _id: USER_A }, body: { title: 'T', content: 'C', tags }, files: [] },
        res
      );
      assert.equal(res.statusCode, 400);
    }

    assert.equal(saveMock.mock.calls.length, 0);
  });

  it('updateNote preserves existing tags when omitted and updates/removes when provided', async () => {
    const existing = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Old Title',
      content: 'Old Body',
      tags: ['alpha', 'beta'],
      attachments: [],
      isDeleted: false,
      save: async function () {
        return this;
      },
    };
    mock.method(Note, 'findOne', async (query) => {
      assert.equal(query.user.toString(), USER_A.toString());
      return existing;
    });

    // Omitted tags -> preserved
    const res1 = makeRes();
    await updateNote(
      { params: { id: NOTE_ID }, user: { _id: USER_A }, body: { title: 'New Title' }, files: [] },
      res1
    );
    assert.equal(res1.statusCode, 200);
    assert.deepEqual(existing.tags, ['alpha', 'beta']);

    // Provided tags -> replaced and lowercased
    const res2 = makeRes();
    await updateNote(
      {
        params: { id: NOTE_ID },
        user: { _id: USER_A },
        body: { tags: JSON.stringify(['Gamma']) },
        files: [],
      },
      res2
    );
    assert.equal(res2.statusCode, 200);
    assert.deepEqual(existing.tags, ['gamma']);

    // Empty array -> removes all tags
    const res3 = makeRes();
    await updateNote(
      { params: { id: NOTE_ID }, user: { _id: USER_A }, body: { tags: [] }, files: [] },
      res3
    );
    assert.equal(res3.statusCode, 200);
    assert.deepEqual(existing.tags, []);
  });

  it('updateNote rejects invalid tags with 400 and scopes query to owner', async () => {
    let seenQuery = null;
    mock.method(Note, 'findOne', async (query) => {
      seenQuery = query;
      return {
        _id: NOTE_ID,
        user: USER_A,
        title: 'Title',
        content: 'Body',
        tags: ['ok'],
        attachments: [],
        isDeleted: false,
      };
    });

    const res = makeRes();
    await updateNote(
      {
        params: { id: NOTE_ID },
        user: { _id: USER_A },
        body: { tags: ['dup', 'DUP'] },
        files: [],
      },
      res
    );

    assert.equal(res.statusCode, 400);
    assert.equal(seenQuery._id, NOTE_ID);
    assert.equal(seenQuery.user.toString(), USER_A.toString());
  });
});

describe('Filtering, search, export, and ownership enforcement', () => {
  it('getAllNotes filters by normalized tag and always includes owner check', async () => {
    const findQueries = [];
    mock.method(Note, 'find', (query) => {
      findQueries.push(query);
      return makeChainableQuery([{ _id: NOTE_ID, user: USER_A, tags: ['work'] }]);
    });
    mock.method(Note, 'countDocuments', async (query) => {
      findQueries.push(query);
      return 1;
    });

    const res = makeRes();
    await getAllNotes(
      { user: { _id: USER_A }, query: { tag: '  Work ', page: '1', limit: '9' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.notes.length, 1);
    for (const q of findQueries) {
      assert.equal(q.user.toString(), USER_A.toString());
      assert.equal(q.tags, 'work');
    }
  });

  it('searchNotes (MongoDB) searches tags and applies optional tag + owner filters', async () => {
    let seenQuery = null;
    mock.method(Note, 'find', (query) => {
      seenQuery = query;
      return makeChainableQuery([{ _id: NOTE_ID, title: 'Demo', tags: ['react'] }]);
    });

    const res = makeRes();
    await searchNotes(
      { user: { _id: USER_A }, query: { q: 'rea', tag: 'React' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(res.body.engine, 'mongodb');
    assert.equal(seenQuery.user.toString(), USER_A.toString());
    assert.equal(seenQuery.tags, 'react');
    assert.ok(seenQuery.$or.some((clause) => 'tags' in clause));
  });

  it('searchNotesInElasticsearch includes tags^2, tags _source, userId, and tags.keyword filter', async () => {
    process.env.ELASTICSEARCH_NODE = 'http://localhost:9200';
    const client = es.getElasticsearchClient();
    assert.ok(client);

    let capturedSearchArgs = null;
    mock.method(client.indices, 'exists', async () => true);
    mock.method(client.indices, 'getMapping', async () => ({
      [es.getNotesIndexName()]: { mappings: { properties: { tags: { type: 'text' } } } },
    }));
    mock.method(client.indices, 'putMapping', async () => ({ acknowledged: true }));
    mock.method(client, 'search', async (args) => {
      capturedSearchArgs = args;
      return {
        hits: {
          total: { value: 1 },
          hits: [
            {
              _id: NOTE_ID.toString(),
              _source: {
                title: 'Study',
                content: 'Notes',
                tags: ['cs', 'exam'],
                isPinned: false,
                hasSummary: false,
              },
            },
          ],
        },
      };
    });

    const result = await es.searchNotesInElasticsearch({
      userId: USER_A,
      query: 'exm',
      tag: 'cs',
    });

    assert.equal(result.total, 1);
    assert.deepEqual(result.notes[0].tags, ['cs', 'exam']);
    assert.ok(capturedSearchArgs._source.includes('tags'));
    const filters = capturedSearchArgs.query.bool.filter;
    assert.deepEqual(filters, [
      { term: { userId: USER_A.toString() } },
      { term: { isDeleted: false } },
      { term: { 'tags.keyword': 'cs' } },
    ]);
    assert.deepEqual(capturedSearchArgs.query.bool.must[0].multi_match.fields, [
      'title^3',
      'tags^2',
      'content',
    ]);
  });

  it('exportUserData scopes to owner and includes tags (defaulting legacy notes to [])', async () => {
    let seenQuery = null;
    mock.method(Note, 'find', (query) => {
      seenQuery = query;
      return makeChainableQuery([
        { _id: NOTE_ID, title: 'Tagged', content: 'Body', tags: ['work'] },
        { _id: new mongoose.Types.ObjectId(), title: 'Legacy', content: 'Old' },
      ]);
    });

    const res = makeRes();
    await exportUserData(
      {
        user: {
          _id: USER_A,
          displayName: 'Alice',
          primaryEmail: 'alice@example.com',
          avatar: [],
          createdAt: new Date('2026-01-01T00:00:00.000Z'),
          hasPassword: true,
          isEmailVerified: true,
        },
      },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(seenQuery.user.toString(), USER_A.toString());
    const parsed = JSON.parse(res.body);
    assert.deepEqual(parsed.notes[0].tags, ['work']);
    assert.deepEqual(parsed.notes[1].tags, []);
  });

  it('prevents cross-user access on get, update, pin, archive, delete, restore, permanent delete, and emptyTrash', async () => {
    const findOneQueries = [];
    mock.method(Note, 'findOne', async (query) => {
      findOneQueries.push(query);
      return null; // Simulate note belonging to USER_A, queried by USER_B
    });
    let deleteQuery = null;
    mock.method(Note, 'findOneAndDelete', async (query) => {
      deleteQuery = query;
      return null;
    });
    let emptyFindQuery = null;
    mock.method(Note, 'find', (query) => {
      emptyFindQuery = query;
      return makeChainableQuery([]);
    });

    const baseReq = { params: { id: NOTE_ID }, user: { _id: USER_B }, body: {} };

    const handlers = [
      getNoteById,
      (req, res) => updateNote({ ...req, body: { title: 'Hacked' }, files: [] }, res),
      togglePinNote,
      toggleArchiveNote,
      deleteNote,
      restoreNote,
    ];

    for (const handler of handlers) {
      const res = makeRes();
      await handler(baseReq, res);
      assert.equal(res.statusCode, 404);
    }

    assert.equal(findOneQueries.length, handlers.length);
    for (const q of findOneQueries) {
      assert.equal(q.user.toString(), USER_B.toString());
    }

    const permRes = makeRes();
    await permanentDeleteNote(baseReq, permRes);
    assert.equal(permRes.statusCode, 404);
    assert.equal(deleteQuery.user.toString(), USER_B.toString());

    const emptyRes = makeRes();
    await emptyTrash(baseReq, emptyRes);
    assert.equal(emptyRes.statusCode, 200);
    assert.equal(emptyFindQuery.user.toString(), USER_B.toString());
  });

  it('getUserTags aggregates active tags scoped strictly to the authenticated owner', async () => {
    let seenPipeline = null;
    mock.method(Note, 'aggregate', async (pipeline) => {
      seenPipeline = pipeline;
      return [{ tag: 'work', count: 3 }, { tag: 'ideas', count: 1 }];
    });

    const res = makeRes();
    await getUserTags({ user: { _id: USER_A } }, res);

    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.tags, [
      { tag: 'work', count: 3 },
      { tag: 'ideas', count: 1 },
    ]);
    assert.equal(seenPipeline[0].$match.user.toString(), USER_A.toString());
    assert.deepEqual(seenPipeline[0].$match.isDeleted, { $ne: true });
    assert.deepEqual(seenPipeline[0].$match.isArchived, { $ne: true });
  });

  it('getAllNotes and searchNotes combine tag, pinned, summarized, and images filters with owner scope', async () => {
    let listQuery = null;
    mock.method(Note, 'find', (query) => {
      listQuery = query;
      return makeChainableQuery([]);
    });
    mock.method(Note, 'countDocuments', async () => 0);

    const listRes = makeRes();
    await getAllNotes(
      {
        user: { _id: USER_A },
        query: { tag: 'Work', pinned: '1', summarized: '1', images: '1', page: '1', limit: '9' },
      },
      listRes
    );

    assert.equal(listRes.statusCode, 200);
    assert.equal(listQuery.user.toString(), USER_A.toString());
    assert.equal(listQuery.tags, 'work');
    assert.equal(listQuery.isPinned, true);
    assert.deepEqual(listQuery.summary, { $exists: true, $nin: ['', null] });
    assert.deepEqual(listQuery['attachments.0'], { $exists: true });

    let searchQuery = null;
    mock.method(Note, 'find', (query) => {
      searchQuery = query;
      return makeChainableQuery([]);
    });

    const searchRes = makeRes();
    await searchNotes(
      {
        user: { _id: USER_A },
        query: { q: 'plan', tag: 'work', pinned: '1', summarized: '1', images: '1' },
      },
      searchRes
    );

    assert.equal(searchRes.statusCode, 200);
    assert.equal(searchQuery.user.toString(), USER_A.toString());
    assert.equal(searchQuery.tags, 'work');
    assert.equal(searchQuery.isPinned, true);
    assert.deepEqual(searchQuery.summary, { $exists: true, $nin: ['', null] });
    assert.deepEqual(searchQuery['attachments.0'], { $exists: true });
  });

  it('searchNotesInElasticsearch applies combined tag, summarized, pinned, and images filters', async () => {
    process.env.ELASTICSEARCH_NODE = 'http://localhost:9200';
    const client = es.getElasticsearchClient();
    let capturedArgs = null;
    mock.method(client.indices, 'exists', async () => true);
    mock.method(client.indices, 'getMapping', async () => ({
      [es.getNotesIndexName()]: { mappings: { properties: { tags: { type: 'text' } } } },
    }));
    mock.method(client.indices, 'putMapping', async () => ({ acknowledged: true }));
    mock.method(client, 'search', async (args) => {
      capturedArgs = args;
      return { hits: { total: { value: 0 }, hits: [] } };
    });

    await es.searchNotesInElasticsearch({
      userId: USER_A,
      query: 'roadmap',
      tag: 'work',
      summarizedOnly: true,
      pinnedOnly: true,
      imagesOnly: true,
    });

    assert.deepEqual(capturedArgs.query.bool.filter, [
      { term: { userId: USER_A.toString() } },
      { term: { isDeleted: false } },
      { term: { 'tags.keyword': 'work' } },
      { term: { hasSummary: true } },
      { term: { isPinned: true } },
      { range: { attachmentCount: { gt: 0 } } },
    ]);
  });
});

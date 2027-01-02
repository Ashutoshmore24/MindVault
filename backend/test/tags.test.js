import { describe, it, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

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
const atlasSearch = await import('../src/utils/atlasSearch.js');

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
  mock.method(NoteChunk, 'deleteMany', async () => ({}));
  mock.method(RagSyncJob, 'deleteOne', async () => ({}));
  mock.method(RagSyncJob, 'findOneAndUpdate', async () => ({}));
});

afterEach(() => {
  mock.restoreAll();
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

  it('buildAtlasSearchPipeline includes exact boosts, conservative fuzzy options, owner filter, mustNot, and postMatch', () => {
    assert.deepEqual(atlasSearch.NOTES_SEARCH_INDEX_DEFINITION.mappings.fields.tags, [
      { type: 'string', analyzer: 'lucene.standard' },
      { type: 'token', normalizer: 'lowercase' },
    ]);
    assert.equal(atlasSearch.buildFuzzyOptions('go'), null);
    assert.equal(atlasSearch.buildFuzzyOptions('ZEPHYR-9942-COBALT'), null);
    assert.deepEqual(atlasSearch.buildFuzzyOptions('ramn'), {
      maxEdits: 1,
      prefixLength: 1,
      maxExpansions: 50,
    });
    assert.deepEqual(atlasSearch.buildFuzzyOptions('recpie'), {
      maxEdits: 1,
      prefixLength: 2,
      maxExpansions: 50,
    });
    assert.deepEqual(atlasSearch.buildFuzzyOptions('photograhy'), {
      maxEdits: 2,
      prefixLength: 2,
      maxExpansions: 50,
    });

    const pipeline = atlasSearch.buildAtlasSearchPipeline({
      userId: USER_A,
      query: 'exm',
      tag: 'CS',
    });
    const compound = pipeline[0].$search.compound;
    assert.equal(pipeline[0].$search.index, 'notes_search_index');
    assert.deepEqual(compound.filter, [
      { equals: { path: 'user', value: USER_A } },
      { equals: { path: 'tags', value: 'cs' } },
    ]);
    assert.deepEqual(compound.mustNot, [
      { equals: { path: 'isDeleted', value: true } },
      { equals: { path: 'isArchived', value: true } },
    ]);
    assert.equal(compound.should[0].text.path, 'title');
    assert.equal(compound.should[0].text.score.boost.value, 5);
    assert.equal(compound.should[0].text.fuzzy, undefined);
    assert.equal(compound.should[3].text.path, 'title');
    assert.equal(compound.should[3].text.score.boost.value, 3);
    assert.deepEqual(compound.should[3].text.fuzzy, {
      maxEdits: 1,
      prefixLength: 1,
      maxExpansions: 50,
    });
    assert.equal(compound.should[4].text.path, 'tags');
    assert.equal(compound.should[4].text.score.boost.value, 2);
    assert.equal(compound.should[5].text.path, 'content');
    assert.deepEqual(pipeline[1].$match, {
      user: USER_A,
      isDeleted: { $ne: true },
      isArchived: { $ne: true },
      tags: 'cs',
    });

    const codePipeline = atlasSearch.buildAtlasSearchPipeline({
      userId: USER_A,
      query: 'force-with-lease',
    });
    assert.equal(codePipeline[0].$search.compound.should[0].phrase.query, 'force-with-lease');
  });

  it('searchNotesInAtlas filters out any unexpected owner mismatch (defense-in-depth)', async () => {
    mock.method(Note, 'aggregate', async () => [
      { _id: NOTE_ID, user: USER_A, title: 'Mine', content: 'Body', tags: ['cs'] },
      { _id: new mongoose.Types.ObjectId(), user: USER_B, title: 'Leak', content: 'Secret', tags: ['cs'] },
    ]);

    const result = await atlasSearch.searchNotesInAtlas({
      userId: USER_A,
      query: 'mine',
      tag: 'cs',
    });

    assert.equal(result.total, 1);
    assert.equal(result.notes[0].title, 'Mine');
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

  it('buildAtlasSearchPipeline applies combined tag, summarized, pinned, and images filters', () => {
    const pipeline = atlasSearch.buildAtlasSearchPipeline({
      userId: USER_A,
      query: 'roadmap',
      tag: 'work',
      summarizedOnly: true,
      pinnedOnly: true,
      imagesOnly: true,
    });

    assert.deepEqual(pipeline[0].$search.compound.filter, [
      { equals: { path: 'user', value: USER_A } },
      { equals: { path: 'tags', value: 'work' } },
      { equals: { path: 'isPinned', value: true } },
    ]);
    assert.deepEqual(pipeline[1].$match, {
      user: USER_A,
      isDeleted: { $ne: true },
      isArchived: { $ne: true },
      tags: 'work',
      isPinned: true,
      summary: { $exists: true, $nin: ['', null] },
      'attachments.0': { $exists: true },
    });
  });

  it('searchNotes uses Atlas Search when connected and falls back cleanly to MongoDB on error', async () => {
    const origDescriptor = Object.getOwnPropertyDescriptor(mongoose.connection, 'readyState');
    Object.defineProperty(mongoose.connection, 'readyState', { value: 1, configurable: true });
    try {
      let seenPipeline = null;
      mock.method(Note, 'aggregate', async (pipeline) => {
        seenPipeline = pipeline;
        return [{ _id: NOTE_ID, user: USER_A, title: 'Spicy Miso Ramen', tags: ['cooking'] }];
      });

      const okRes = makeRes();
      await searchNotes({ user: { _id: USER_A }, query: { q: 'ramn' } }, okRes);
      assert.equal(okRes.statusCode, 200);
      assert.equal(okRes.body.engine, 'atlas-search');
      assert.equal(okRes.body.notes.length, 1);
      assert.equal(String(seenPipeline[0].$search.compound.filter[0].equals.value), String(USER_A));

      mock.restoreAll();
      mock.method(Note, 'aggregate', async () => {
        throw new Error('Index missing');
      });
      mock.method(Note, 'find', () =>
        makeChainableQuery([{ _id: NOTE_ID, title: 'Fallback Ramen', tags: ['cooking'] }])
      );

      const fbRes = makeRes();
      await searchNotes({ user: { _id: USER_A }, query: { q: 'Ramen' } }, fbRes);
      assert.equal(fbRes.statusCode, 200);
      assert.equal(fbRes.body.engine, 'mongodb-fallback');
      assert.equal(fbRes.body.notes.length, 1);
    } finally {
      if (origDescriptor) Object.defineProperty(mongoose.connection, 'readyState', origDescriptor);
      else delete mongoose.connection.readyState;
    }
  });
});

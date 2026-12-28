import { describe, it, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const { default: Note } = await import('../src/models/Note.js');
const {
  getAllNotes,
  searchNotes,
  resolveSortOption,
  sortNotesList,
} = await import('../src/controllers/notes.controller.js');
delete process.env.ELASTICSEARCH_NODE;

const USER_A = new mongoose.Types.ObjectId('64b00000000000000000000a');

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

const makeChain = (resolvedValue, tracker = {}) => {
  const chain = {
    sort(arg) {
      tracker.sort = arg;
      return chain;
    },
    collation(arg) {
      tracker.collation = arg;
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
  delete process.env.ELASTICSEARCH_NODE;
});

afterEach(() => {
  mock.restoreAll();
  delete process.env.ELASTICSEARCH_NODE;
});

describe('Note sorting (updated, created, title — pinned first)', () => {
  it('resolveSortOption defaults to created and keeps isPinned first on every option', () => {
    const def = resolveSortOption('invalid');
    assert.equal(def.key, 'created');
    assert.deepEqual(def.mongoSort, { isPinned: -1, createdAt: -1, _id: -1 });

    const updated = resolveSortOption('updated');
    assert.equal(updated.key, 'updated');
    assert.deepEqual(updated.mongoSort, { isPinned: -1, updatedAt: -1, _id: -1 });

    const title = resolveSortOption('title');
    assert.equal(title.key, 'title');
    assert.deepEqual(title.mongoSort, { isPinned: -1, title: 1, _id: -1 });
    assert.deepEqual(title.collation, { locale: 'en', strength: 2 });
  });

  it('sortNotesList always places pinned notes first across updated, created, and title sorts', () => {
    const sample = [
      {
        _id: '1',
        title: 'zebra',
        isPinned: false,
        createdAt: '2026-01-03T00:00:00Z',
        updatedAt: '2026-01-10T00:00:00Z',
      },
      {
        _id: '2',
        title: 'Beta',
        isPinned: true,
        createdAt: '2026-01-01T00:00:00Z',
        updatedAt: '2026-01-02T00:00:00Z',
      },
      {
        _id: '3',
        title: 'apple',
        isPinned: false,
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-05T00:00:00Z',
      },
      {
        _id: '4',
        title: 'alpha',
        isPinned: true,
        createdAt: '2026-01-02T00:00:00Z',
        updatedAt: '2026-01-01T00:00:00Z',
      },
    ];

    assert.deepEqual(
      sortNotesList(sample, 'title').map((n) => n._id),
      ['4', '2', '3', '1']
    );
    assert.deepEqual(
      sortNotesList(sample, 'updated').map((n) => n._id),
      ['2', '4', '1', '3']
    );
    assert.deepEqual(
      sortNotesList(sample, 'created').map((n) => n._id),
      ['4', '2', '1', '3']
    );
  });

  it('getAllNotes applies sort + tag filter + owner scoping together', async () => {
    const tracker = {};
    let seenQuery = null;
    mock.method(Note, 'find', (query) => {
      seenQuery = query;
      return makeChain([], tracker);
    });
    mock.method(Note, 'countDocuments', async () => 0);

    const res = makeRes();
    await getAllNotes(
      { user: { _id: USER_A }, query: { sort: 'title', tag: 'work', page: '1', limit: '9' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(seenQuery.user.toString(), USER_A.toString());
    assert.equal(seenQuery.tags, 'work');
    assert.deepEqual(tracker.sort, { isPinned: -1, title: 1, _id: -1 });
    assert.deepEqual(tracker.collation, { locale: 'en', strength: 2 });
  });

  it('searchNotes applies updated sort + tag filter + owner scoping together', async () => {
    const tracker = {};
    let seenQuery = null;
    mock.method(Note, 'find', (query) => {
      seenQuery = query;
      return makeChain([], tracker);
    });

    const res = makeRes();
    await searchNotes(
      { user: { _id: USER_A }, query: { q: 'plan', tag: 'study', sort: 'updated' } },
      res
    );

    assert.equal(res.statusCode, 200);
    assert.equal(seenQuery.user.toString(), USER_A.toString());
    assert.equal(seenQuery.tags, 'study');
    assert.deepEqual(tracker.sort, { isPinned: -1, updatedAt: -1, _id: -1 });
  });
});

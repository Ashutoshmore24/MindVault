import { describe, it, mock, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

process.env.NODE_ENV = 'test';
delete process.env.ELASTICSEARCH_NODE;

const { default: Note } = await import('../src/models/Note.js');
const { default: NoteChunk } = await import('../src/models/NoteChunk.js');
const { default: RagSyncJob } = await import('../src/models/RagSyncJob.js');
const { default: User } = await import('../src/models/User.js');
const { default: AuthToken } = await import('../src/models/AuthToken.js');
const { default: UsageEvent } = await import('../src/models/UsageEvent.js');
const {
  chunkNote,
  computeNoteContentHash,
  estimateTokens,
  isNoteIndexable,
} = await import('../src/utils/chunker.js');
const {
  EMBEDDING_MODEL,
  EMBEDDING_DIMENSIONS,
  embed,
  formatEmbeddingInput,
  parseRetryAfterMs,
  EmbeddingError,
  resetEmbeddingQuotaStateForTests,
} = await import('../src/utils/embed.js');
const {
  enqueueNoteIndex,
  syncNoteChunksById,
  processPendingRagJobs,
  resetThrottleStateForTests,
} = await import('../src/utils/ragSync.js');
const {
  createNote,
  updateNote,
  toggleArchiveNote,
  deleteNote,
  restoreNote,
  permanentDeleteNote,
  emptyTrash,
} = await import('../src/controllers/notes.controller.js');
const { permanentlyDeleteUser } = await import('../src/utils/accountCleanup.js');
const { runBackfill } = await import('../scripts/backfillEmbeddings.js');

delete process.env.ELASTICSEARCH_NODE;

const USER_A = new mongoose.Types.ObjectId('64c00000000000000000000a');
const NOTE_ID = new mongoose.Types.ObjectId('64c000000000000000000101');
const fakeVec = (fill = 0.01) => Array(EMBEDDING_DIMENSIONS).fill(fill);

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

const makeChain = (value) => {
  const chain = {
    select: () => chain,
    sort: () => chain,
    limit: () => chain,
    lean: async () => value,
    then: (onFulfilled, onRejected) => Promise.resolve(value).then(onFulfilled, onRejected),
  };
  return chain;
};

beforeEach(() => {
  process.env.NODE_ENV = 'test';
  delete process.env.ELASTICSEARCH_NODE;
  resetThrottleStateForTests();
  resetEmbeddingQuotaStateForTests();
});

afterEach(() => {
  mock.restoreAll();
  resetThrottleStateForTests();
  resetEmbeddingQuotaStateForTests();
});

describe('Phase 1 — Chunker & Content Hash', () => {
  it('prepends title and tags to every chunk and respects ~300-500 token sizing', () => {
    const paragraph = (label) =>
      `${label} ` +
      'This paragraph discusses distributed caching, write-through strategies, eviction policies, and latency budgets in detail. '.repeat(
        6
      );

    const content = [
      '# Architecture Overview',
      paragraph('Intro'),
      '## Caching Layer',
      paragraph('Cache A'),
      paragraph('Cache B'),
      '## Database Sharding',
      paragraph('Shard A'),
      paragraph('Shard B'),
      paragraph('Shard C'),
    ].join('\n\n');

    const chunks = chunkNote({
      title: 'System Design Notes',
      tags: ['Backend', 'design'],
      content,
    });

    assert.ok(chunks.length >= 2, `Expected multiple chunks, got ${chunks.length}`);
    chunks.forEach((chunk, idx) => {
      assert.equal(chunk.chunkIndex, idx);
      assert.match(chunk.text, /^Title: System Design Notes\nTags: backend, design\n\n/);
      assert.ok(estimateTokens(chunk.text) <= 520, `Chunk too large: ${estimateTokens(chunk.text)}`);
    });
  });

  it('keeps fenced code blocks intact when they fit under the max token budget', () => {
    const code = '```js\nfunction add(a, b) {\n  return a + b;\n}\n```';
    const chunks = chunkNote({
      title: 'JS Helpers',
      tags: ['js'],
      content: `# Helpers\n\n${code}\n\nSimple helper example.`,
    });

    assert.equal(chunks.length, 1);
    assert.ok(chunks[0].text.includes(code));
  });

  it('splits oversized single paragraphs cleanly below max token ceiling', () => {
    const huge = 'Word '.repeat(1200);
    const chunks = chunkNote({ title: 'Huge', tags: [], content: huge });
    assert.ok(chunks.length >= 3);
    for (const chunk of chunks) {
      assert.ok(estimateTokens(chunk.text) <= 520);
      assert.match(chunk.text, /^Title: Huge\n\n/);
    }
  });

  it('computes deterministic contentHash independent of tag ordering and detects changes', () => {
    const h1 = computeNoteContentHash({ title: 'T', content: 'C', tags: ['b', 'a'] });
    const h2 = computeNoteContentHash({ title: 'T', content: 'C', tags: ['A', 'B'] });
    const h3 = computeNoteContentHash({ title: 'T', content: 'C2', tags: ['a', 'b'] });
    const h4 = computeNoteContentHash({ title: 'T', content: 'C', tags: ['a', 'b'] }, 'other-model');

    assert.equal(h1, h2);
    assert.notEqual(h1, h3);
    assert.notEqual(h1, h4);
  });

  it('isNoteIndexable excludes archived and deleted notes', () => {
    assert.equal(isNoteIndexable({ _id: NOTE_ID, user: USER_A }), true);
    assert.equal(isNoteIndexable({ _id: NOTE_ID, user: USER_A, isArchived: true }), false);
    assert.equal(isNoteIndexable({ _id: NOTE_ID, user: USER_A, isDeleted: true }), false);
  });
});

describe('Phase 1 — Gemini Embedding 2 helper & free-tier throttling', () => {
  it('uses gemini-embedding-2 with 512 dims and formats document/search/query prompts', () => {
    assert.equal(EMBEDDING_MODEL, 'gemini-embedding-2');
    assert.equal(EMBEDDING_DIMENSIONS, 512);
    assert.equal(
      formatEmbeddingInput('Title: Limits\nTags: a, b\n\nMax 5 tags.', 'document'),
      'title: Limits | text: Tags: a, b\n\nMax 5 tags.'
    );
    assert.equal(formatEmbeddingInput('Plain text', 'document'), 'title: none | text: Plain text');
    assert.equal(
      formatEmbeddingInput('tag limit', 'search'),
      'task: search result | query: tag limit'
    );
    assert.equal(
      formatEmbeddingInput('How many tags?', 'query'),
      'task: question answering | query: How many tags?'
    );
  });

  it('parses Retry-After seconds, protobuf duration strings, and HTTP dates', () => {
    assert.equal(parseRetryAfterMs('12'), 12000);
    assert.equal(parseRetryAfterMs('15s'), 15000);
    const future = new Date(100000 + 25000).toUTCString();
    const diff = parseRetryAfterMs(future, 100000);
    assert.ok(diff >= 24000 && diff <= 25000);
    assert.equal(parseRetryAfterMs('invalid'), null);
  });

  it('wraps each item as its own Content object, retries on 429 honoring retryDelay, and returns 512-dim vectors', async () => {
    let calls = 0;
    const sleeps = [];
    const embedContentFn = async (params) => {
      calls += 1;
      assert.equal(params.model, 'gemini-embedding-2');
      assert.equal(params.config.outputDimensionality, 512);
      assert.deepEqual(params.contents, [
        { parts: [{ text: 'title: A | text: One' }] },
        { parts: [{ text: 'title: none | text: Two' }] },
      ]);

      if (calls === 1) {
        const err = new Error('RESOURCE_EXHAUSTED');
        err.status = 429;
        err.errorDetails = [{ retryDelay: '5s' }];
        throw err;
      }
      return {
        embeddings: [{ values: fakeVec(0.5) }, { values: fakeVec(0.25) }],
      };
    };

    const vectors = await embed(['Title: A\n\nOne', 'Two'], 'document', {
      maxRetries: 2,
      useDbQuota: false,
      embedContentFn,
      sleep: async (ms) => {
        sleeps.push(ms);
      },
    });

    assert.equal(calls, 2);
    assert.deepEqual(sleeps, [5000]);
    assert.equal(vectors.length, 2);
    assert.equal(vectors[0].length, 512);
  });

  it('counts every item individually against RPM, TPM, and daily RPD caps', async () => {
    let now = 1_700_000_000_000;
    const mockEmbedFn = async (params) => ({
      embeddings: params.contents.map(() => ({ values: fakeVec(0.1) })),
    });

    // RPM cap = 3 items
    await embed(['a', 'b'], 'query', {
      useDbQuota: false,
      waitForBudget: false,
      nowFn: () => now,
      limits: { maxRpm: 3, maxTpm: 1000, maxRpd: 10, maxBatchSize: 16 },
      embedContentFn: mockEmbedFn,
    });
    await assert.rejects(
      () =>
        embed(['c', 'd'], 'query', {
          useDbQuota: false,
          waitForBudget: false,
          nowFn: () => now,
          limits: { maxRpm: 3, maxTpm: 1000, maxRpd: 10, maxBatchSize: 16 },
          embedContentFn: mockEmbedFn,
        }),
      (err) => err instanceof EmbeddingError && err.status === 429
    );

    // Wait mode sleeps past the 60s window and succeeds
    const sleeps = [];
    await embed(['c'], 'query', {
      useDbQuota: false,
      waitForBudget: true,
      nowFn: () => now,
      sleep: async (ms) => {
        sleeps.push(ms);
        now += ms + 100;
      },
      limits: { maxRpm: 2, maxTpm: 1000, maxRpd: 10, maxBatchSize: 16 },
      embedContentFn: mockEmbedFn,
    });
    assert.ok(sleeps.length === 1 && sleeps[0] > 0);

    // Daily RPD cap rejects cleanly with 429
    resetEmbeddingQuotaStateForTests();
    await embed(['one', 'two'], 'query', {
      useDbQuota: false,
      waitForBudget: false,
      nowFn: () => now,
      limits: { maxRpm: 10, maxTpm: 1000, maxRpd: 2, maxBatchSize: 16 },
      embedContentFn: mockEmbedFn,
    });
    await assert.rejects(
      () =>
        embed(['three'], 'query', {
          useDbQuota: false,
          waitForBudget: false,
          nowFn: () => now,
          limits: { maxRpm: 10, maxTpm: 1000, maxRpd: 2, maxBatchSize: 16 },
          embedContentFn: mockEmbedFn,
        }),
      (err) => err instanceof EmbeddingError && err.status === 429 && /daily/i.test(err.message)
    );

    // TPM cap rejects cleanly with 429
    resetEmbeddingQuotaStateForTests();
    await assert.rejects(
      () =>
        embed(['x'.repeat(200)], 'query', {
          useDbQuota: false,
          waitForBudget: false,
          nowFn: () => now,
          limits: { maxRpm: 10, maxTpm: 20, maxRpd: 10, maxBatchSize: 16 },
          embedContentFn: mockEmbedFn,
        }),
      (err) => err instanceof EmbeddingError && err.status === 429
    );
  });

  it('throws EmbeddingError on invalid vector dimensions or count', async () => {
    await assert.rejects(
      () =>
        embed(['hello'], 'query', {
          useDbQuota: false,
          embedContentFn: async () => ({
            embeddings: [{ values: [0.1, 0.2] }],
          }),
        }),
      /invalid embedding dimensions/i
    );
  });
});

describe('Phase 1 — Sync queue, stale-write protection & throttling', () => {
  it('enqueueNoteIndex saves RagSyncJob before returning and does not call embedding provider', async () => {
    const events = [];
    mock.method(RagSyncJob, 'findOneAndUpdate', async (filter, update) => {
      events.push({ filter, update });
      return { noteId: NOTE_ID, status: 'pending' };
    });

    await enqueueNoteIndex(
      { _id: NOTE_ID, user: USER_A, title: 'T', content: 'Body', tags: ['a'] },
      { triggerBackground: false }
    );

    assert.equal(events.length, 1);
    assert.equal(events[0].filter.noteId, NOTE_ID);
    assert.equal(events[0].update.$set.user, USER_A);
    assert.equal(events[0].update.$set.status, 'pending');
    assert.ok(events[0].update.$set.expectedHash.length === 64);
  });

  it('skips re-embedding when existing chunks match contentHash and model', async () => {
    const note = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Cached Note',
      content: 'Unchanged content',
      tags: ['ok'],
      isDeleted: false,
      isArchived: false,
    };
    const hash = computeNoteContentHash(note, EMBEDDING_MODEL);
    mock.method(Note, 'findById', () => makeChain(note));
    mock.method(NoteChunk, 'find', () =>
      makeChain([{ contentHash: hash, model: EMBEDDING_MODEL, chunkIndex: 0 }])
    );
    const deleteJob = mock.method(RagSyncJob, 'deleteOne', async () => ({}));

    let embedCalls = 0;
    const result = await syncNoteChunksById(NOTE_ID, {
      embedFn: async () => {
        embedCalls += 1;
        return [fakeVec()];
      },
    });

    assert.equal(result.status, 'unchanged');
    assert.equal(embedCalls, 0);
    assert.equal(deleteJob.mock.calls.length, 1);
  });

  it('prevents stale write when note is EDITED during embedding and re-queues newer hash', async () => {
    const originalNote = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Original Title',
      content: 'Original Content',
      tags: ['v1'],
      isDeleted: false,
      isArchived: false,
    };
    const editedNote = {
      ...originalNote,
      content: 'Edited Content While Embedding',
      tags: ['v2'],
    };

    let findByIdCount = 0;
    mock.method(Note, 'findById', () => {
      findByIdCount += 1;
      return makeChain(findByIdCount === 1 ? originalNote : editedNote);
    });
    mock.method(NoteChunk, 'find', () => makeChain([]));
    const bulkWriteMock = mock.method(NoteChunk, 'bulkWrite', async () => ({}));
    let requeuedUpdate = null;
    mock.method(RagSyncJob, 'findOneAndUpdate', async (_filter, update) => {
      requeuedUpdate = update;
      return {};
    });

    const result = await syncNoteChunksById(NOTE_ID, {
      embedFn: async (texts) => texts.map(() => fakeVec(0.2)),
    });

    assert.equal(result.status, 'stale_edited');
    assert.equal(bulkWriteMock.mock.calls.length, 0);
    assert.equal(
      requeuedUpdate.$set.expectedHash,
      computeNoteContentHash(editedNote, EMBEDDING_MODEL)
    );
    assert.equal(requeuedUpdate.$set.status, 'pending');
  });

  it('prevents stale write when note is DELETED during embedding and cleans up chunks', async () => {
    const originalNote = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Temp',
      content: 'Will be deleted mid-embed',
      tags: [],
      isDeleted: false,
      isArchived: false,
    };

    let findByIdCount = 0;
    mock.method(Note, 'findById', () => {
      findByIdCount += 1;
      return makeChain(findByIdCount === 1 ? originalNote : null);
    });
    mock.method(NoteChunk, 'find', () => makeChain([]));
    const bulkWriteMock = mock.method(NoteChunk, 'bulkWrite', async () => ({}));
    const deleteChunksMock = mock.method(NoteChunk, 'deleteMany', async () => ({}));
    const deleteJobMock = mock.method(RagSyncJob, 'deleteOne', async () => ({}));

    const result = await syncNoteChunksById(NOTE_ID, {
      embedFn: async (texts) => texts.map(() => fakeVec(0.3)),
    });

    assert.equal(result.status, 'stale_removed');
    assert.equal(bulkWriteMock.mock.calls.length, 0);
    assert.equal(deleteChunksMock.mock.calls.length, 1);
    assert.equal(deleteJobMock.mock.calls.length, 1);
  });

  it('prevents stale write when note is ARCHIVED during embedding', async () => {
    const active = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Note',
      content: 'Body',
      tags: [],
      isDeleted: false,
      isArchived: false,
    };
    let reads = 0;
    mock.method(Note, 'findById', () => {
      reads += 1;
      return makeChain(reads === 1 ? active : { ...active, isArchived: true });
    });
    mock.method(NoteChunk, 'find', () => makeChain([]));
    const bulkWriteMock = mock.method(NoteChunk, 'bulkWrite', async () => ({}));
    const deleteChunksMock = mock.method(NoteChunk, 'deleteMany', async () => ({}));
    mock.method(RagSyncJob, 'deleteOne', async () => ({}));

    const result = await syncNoteChunksById(NOTE_ID, {
      embedFn: async (texts) => texts.map(() => fakeVec()),
    });

    assert.equal(result.status, 'stale_removed');
    assert.equal(bulkWriteMock.mock.calls.length, 0);
    assert.equal(deleteChunksMock.mock.calls.length, 1);
  });

  it('worker honours 429 Retry-After, pauses queue, and schedules retry backoff', async () => {
    const jobId = new mongoose.Types.ObjectId();
    let jobReads = 0;
    mock.method(RagSyncJob, 'findOneAndUpdate', async () => {
      jobReads += 1;
      return jobReads === 1
        ? { _id: jobId, user: USER_A, noteId: NOTE_ID, attempts: 0 }
        : null;
    });
    mock.method(Note, 'findById', () =>
      makeChain({
        _id: NOTE_ID,
        user: USER_A,
        title: 'Rate limited',
        content: 'Body',
        tags: [],
        isDeleted: false,
        isArchived: false,
      })
    );
    mock.method(NoteChunk, 'find', () => makeChain([]));

    let updatedJob = null;
    mock.method(RagSyncJob, 'updateOne', async (_filter, update) => {
      updatedJob = update;
      return {};
    });

    const beforeMs = Date.now();
    const stats = await processPendingRagJobs({
      forceRunWithoutKey: true,
      config: {
        maxRpm: 3,
        minIntervalMs: 20000,
        batchSize: 8,
        baseRetryMs: 20000,
        maxRetryMs: 300000,
        workerIntervalMs: 30000,
        maxJobsPerRun: 5,
        maxAttempts: 8,
        staleLockMs: 300000,
      },
      embedFn: async () => {
        throw new EmbeddingError('Gemini embedding error 429', {
          status: 429,
          retryAfterMs: 45000,
          retryable: true,
        });
      },
    });

    assert.equal(stats.deferred, 1);
    assert.equal(updatedJob.$set.status, 'pending');
    assert.equal(updatedJob.$set.attempts, 1);
    assert.ok(updatedJob.$set.nextRetryAt.getTime() >= beforeMs + 44000);

    // Subsequent tick must respect worker throttle pause without querying jobs
    const skipped = await processPendingRagJobs({ forceRunWithoutKey: true });
    assert.equal(skipped.skipped, 'throttled');
  });

  it('keeps jobs pending on 429 even when attempts exceed maxAttempts', async () => {
    const jobId = new mongoose.Types.ObjectId();
    mock.method(RagSyncJob, 'findOneAndUpdate', async () => ({
      _id: jobId,
      user: USER_A,
      noteId: NOTE_ID,
      attempts: 10,
    }));
    mock.method(Note, 'findById', () =>
      makeChain({
        _id: NOTE_ID,
        user: USER_A,
        title: 'Daily limit hit',
        content: 'Body',
        tags: [],
        isDeleted: false,
        isArchived: false,
      })
    );
    mock.method(NoteChunk, 'find', () => makeChain([]));

    let updatedJob = null;
    mock.method(RagSyncJob, 'updateOne', async (_filter, update) => {
      updatedJob = update;
      return {};
    });

    await processPendingRagJobs({
      forceRunWithoutKey: true,
      config: {
        maxRpm: 30,
        minIntervalMs: 2000,
        batchSize: 16,
        baseRetryMs: 20000,
        maxRetryMs: 300000,
        workerIntervalMs: 30000,
        maxJobsPerRun: 1,
        maxAttempts: 3,
        staleLockMs: 300000,
      },
      embedFn: async () => {
        throw new EmbeddingError('Daily cap hit', { status: 429, retryAfterMs: 60000 });
      },
    });

    assert.equal(updatedJob.$set.status, 'pending');
  });

  it('re-embeds when stored chunk model differs from active EMBEDDING_MODEL', async () => {
    const note = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Old model note',
      content: 'Needs re-embedding',
      tags: [],
      isDeleted: false,
      isArchived: false,
    };
    const hash = computeNoteContentHash(note, EMBEDDING_MODEL);
    mock.method(Note, 'findById', () => makeChain(note));
    mock.method(NoteChunk, 'find', () =>
      makeChain([{ contentHash: hash, model: 'previous-embedding-model', chunkIndex: 0 }])
    );
    let writtenModel = '';
    mock.method(NoteChunk, 'bulkWrite', async (ops) => {
      writtenModel = ops[0].updateOne.update.$set.model;
      return {};
    });
    mock.method(NoteChunk, 'deleteMany', async () => ({}));
    mock.method(RagSyncJob, 'deleteOne', async () => ({}));

    const result = await syncNoteChunksById(NOTE_ID, {
      embedFn: async (texts) => texts.map(() => fakeVec(0.4)),
    });

    assert.equal(result.status, 'indexed');
    assert.equal(writtenModel, EMBEDDING_MODEL);
  });
});

describe('Phase 1 — Lifecycle wiring & backfill', () => {
  it('createNote persists RagSyncJob before responding and never fails if embedding fails', async () => {
    const order = [];
    mock.method(Note.prototype, 'save', async function () {
      this._id = NOTE_ID;
      order.push('note_saved');
      return this;
    });
    mock.method(RagSyncJob, 'findOneAndUpdate', async () => {
      order.push('job_enqueued');
      return { noteId: NOTE_ID };
    });

    const res = makeRes();
    const origJson = res.json.bind(res);
    res.json = (payload) => {
      order.push('response_sent');
      return origJson(payload);
    };

    await createNote(
      { user: { _id: USER_A }, body: { title: 'Fast Save', content: 'Content' }, files: [] },
      res
    );

    assert.equal(res.statusCode, 201);
    assert.deepEqual(order, ['note_saved', 'job_enqueued', 'response_sent']);
  });

  it('syncs chunks across update, archive, unarchive, trash, restore, permanentDelete, emptyTrash & accountCleanup', async () => {
    const enqueueMock = mock.method(RagSyncJob, 'findOneAndUpdate', async () => ({}));
    const deleteChunksMock = mock.method(NoteChunk, 'deleteMany', async () => ({}));
    const deleteJobMock = mock.method(RagSyncJob, 'deleteOne', async () => ({}));
    const deleteManyJobsMock = mock.method(RagSyncJob, 'deleteMany', async () => ({}));

    const activeNote = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Old',
      content: 'Body',
      tags: [],
      attachments: [],
      isDeleted: false,
      isArchived: false,
      save: async function () {
        return this;
      },
    };

    mock.method(Note, 'findOne', async () => activeNote);
    await updateNote(
      { params: { id: NOTE_ID }, user: { _id: USER_A }, body: { title: 'Updated' }, files: [] },
      makeRes()
    );
    assert.equal(enqueueMock.mock.calls.length, 1);

    await toggleArchiveNote(
      { params: { id: NOTE_ID }, user: { _id: USER_A }, body: { isArchived: true } },
      makeRes()
    );
    assert.equal(deleteChunksMock.mock.calls.length, 1);
    assert.equal(deleteJobMock.mock.calls.length, 1);

    await toggleArchiveNote(
      { params: { id: NOTE_ID }, user: { _id: USER_A }, body: { isArchived: false } },
      makeRes()
    );
    assert.equal(enqueueMock.mock.calls.length, 2);

    await deleteNote({ params: { id: NOTE_ID }, user: { _id: USER_A } }, makeRes());
    assert.equal(deleteChunksMock.mock.calls.length, 2);

    activeNote.isDeleted = true;
    await restoreNote({ params: { id: NOTE_ID }, user: { _id: USER_A } }, makeRes());
    assert.equal(enqueueMock.mock.calls.length, 3);

    mock.method(Note, 'findOneAndDelete', async () => ({ _id: NOTE_ID, user: USER_A, attachments: [] }));
    await permanentDeleteNote({ params: { id: NOTE_ID }, user: { _id: USER_A } }, makeRes());
    assert.equal(deleteChunksMock.mock.calls.length, 3);

    mock.method(Note, 'find', () =>
      makeChain([{ _id: NOTE_ID, attachments: [] }])
    );
    mock.method(Note, 'deleteMany', async () => ({ deletedCount: 1 }));
    await emptyTrash({ user: { _id: USER_A } }, makeRes());
    assert.equal(deleteChunksMock.mock.calls.length, 4);

    // Account cleanup deletes all NoteChunks and RagSyncJobs for purged user
    mock.method(User, 'findById', async () => ({ _id: USER_A, avatarPublicId: '' }));
    mock.method(User, 'findByIdAndDelete', async () => ({}));
    mock.method(AuthToken, 'deleteMany', async () => ({}));
    mock.method(UsageEvent, 'deleteMany', async () => ({}));
    mock.method(mongoose.connection, 'collection', () => ({ deleteMany: async () => ({}) }));
    await permanentlyDeleteUser(USER_A);

    assert.ok(deleteChunksMock.mock.calls.some((c) => String(c.arguments[0].user) === String(USER_A)));
    assert.equal(deleteManyJobsMock.mock.calls.length, 1);
    assert.equal(String(deleteManyJobsMock.mock.calls[0].arguments[0].user), String(USER_A));
  });

  it('runBackfill skips unchanged notes, batches calls, and respects dryRun', async () => {
    const unchangedNote = {
      _id: new mongoose.Types.ObjectId(),
      user: USER_A,
      title: 'Already Synced',
      content: 'Short body',
      tags: ['done'],
      isDeleted: false,
      isArchived: false,
    };
    const pendingNote = {
      _id: NOTE_ID,
      user: USER_A,
      title: 'Needs Sync',
      content: 'A '.repeat(900),
      tags: ['new'],
      isDeleted: false,
      isArchived: false,
    };
    const unchangedHash = computeNoteContentHash(unchangedNote, EMBEDDING_MODEL);

    mock.method(Note, 'find', () => makeChain([unchangedNote, pendingNote]));
    mock.method(Note, 'findById', () => makeChain(pendingNote));
    mock.method(NoteChunk, 'find', (filter) =>
      makeChain(
        String(filter.noteId) === String(unchangedNote._id)
          ? [{ contentHash: unchangedHash, model: EMBEDDING_MODEL }]
          : []
      )
    );
    const bulkMock = mock.method(NoteChunk, 'bulkWrite', async () => ({}));
    mock.method(NoteChunk, 'deleteMany', async () => ({}));
    mock.method(RagSyncJob, 'deleteOne', async () => ({}));

    let embedCalls = 0;
    const stats = await runBackfill({
      batchSize: 1,
      rpm: 600,
      sleep: async () => {},
      embedFn: async (texts) => {
        embedCalls += 1;
        return texts.map(() => fakeVec(0.7));
      },
    });

    assert.equal(stats.scanned, 2);
    assert.equal(stats.skippedUnchanged, 1);
    assert.equal(stats.indexedNotes, 1);
    assert.equal(stats.embeddedChunks, embedCalls);
    assert.equal(bulkMock.mock.calls.length, 1);

    // Dry run performs zero embeddings or DB writes
    let dryEmbedCalls = 0;
    const dryStats = await runBackfill({
      dryRun: true,
      embedFn: async () => {
        dryEmbedCalls += 1;
        return [];
      },
    });
    assert.equal(dryEmbedCalls, 0);
    assert.equal(dryStats.indexedNotes, 1);
    assert.equal(dryStats.skippedUnchanged, 1);
  });
});

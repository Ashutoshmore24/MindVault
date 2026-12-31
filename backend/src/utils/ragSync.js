import Note from '../models/Note.js';
import NoteChunk from '../models/NoteChunk.js';
import RagSyncJob from '../models/RagSyncJob.js';
import {
  EMBEDDING_MODEL,
  embed as defaultEmbed,
  isEmbeddingConfigured,
  isEmbeddingRateLimitError,
} from './embed.js';
import {
  chunkNote,
  computeNoteContentHash,
  isNoteIndexable,
} from './chunker.js';

const parsePositiveInt = (raw, fallback) => {
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const getRagWorkerConfig = () => {
  // Keep background worker pacing well below Gemini Embedding 2 free limits (100 RPM, 30K TPM, 1,000 RPD)
  const maxRpm = parsePositiveInt(process.env.RAG_WORKER_MAX_RPM, 30);
  const minIntervalMs = Math.ceil(60000 / maxRpm);
  return {
    maxRpm,
    minIntervalMs,
    batchSize: parsePositiveInt(process.env.GEMINI_EMBED_BATCH_SIZE, 16),
    baseRetryMs: parsePositiveInt(process.env.GEMINI_EMBED_BASE_RETRY_MS, 20000),
    maxRetryMs: parsePositiveInt(process.env.GEMINI_EMBED_MAX_RETRY_MS, 60 * 60 * 1000),
    workerIntervalMs: parsePositiveInt(process.env.RAG_WORKER_INTERVAL_MS, 30000),
    maxJobsPerRun: parsePositiveInt(process.env.RAG_WORKER_MAX_JOBS_PER_RUN, 4),
    maxAttempts: parsePositiveInt(process.env.RAG_JOB_MAX_ATTEMPTS, 8),
    staleLockMs: parsePositiveInt(process.env.RAG_JOB_STALE_LOCK_MS, 5 * 60 * 1000),
  };
};

const defaultSleep = (ms) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });

let workerRunning = false;
let nextAllowedEmbedAt = 0;

export const resetThrottleStateForTests = () => {
  workerRunning = false;
  nextAllowedEmbedAt = 0;
};

export const getNextAllowedEmbedAt = () => nextAllowedEmbedAt;

/**
 * Deletes all stored chunks and pending sync jobs for a single note.
 */
export const removeNoteChunks = async (noteId, userId = null) => {
  if (!noteId) return;
  const chunkFilter = userId ? { noteId, user: userId } : { noteId };
  const jobFilter = userId ? { noteId, user: userId } : { noteId };
  await Promise.all([
    NoteChunk.deleteMany(chunkFilter),
    RagSyncJob.deleteOne(jobFilter),
  ]);
};

/**
 * Deletes all stored chunks and pending sync jobs for a user (account purge).
 */
export const removeAllUserChunks = async (userId) => {
  if (!userId) return;
  await Promise.all([
    NoteChunk.deleteMany({ user: userId }),
    RagSyncJob.deleteMany({ user: userId }),
  ]);
};

const computeRetryDelayMs = (err, attempts, config) => {
  if (Number.isFinite(err?.retryAfterMs) && err.retryAfterMs > 0) {
    // Honour long Retry-After values (e.g. daily RPD reset until midnight Pacific)
    return Math.min(24 * 60 * 60 * 1000, Math.max(err.retryAfterMs, config.minIntervalMs));
  }
  const exp = config.baseRetryMs * 2 ** Math.max(0, attempts - 1);
  return Math.min(config.maxRetryMs, Math.max(exp, config.minIntervalMs));
};

const clearJobIfUnchanged = async (noteId, expectedHash) => {
  await RagSyncJob.deleteOne({
    noteId,
    $or: [{ expectedHash }, { expectedHash: '' }],
  });
};

const requeueForNewerHash = async (noteId, userId, newerHash) => {
  await RagSyncJob.findOneAndUpdate(
    { noteId },
    {
      $set: {
        user: userId,
        status: 'pending',
        expectedHash: newerHash,
        nextRetryAt: new Date(),
        lockedAt: null,
        lastError: '',
      },
    },
    { upsert: true }
  );
};

/**
 * Syncs a note's vector chunks safely:
 * 1. Skips & removes chunks if note is missing, archived, or deleted.
 * 2. Skips re-embedding if existing chunks already match contentHash + model.
 * 3. Calls the embedding provider outside the save HTTP path.
 * 4. Re-reads the note right after embedding returns to prevent stale writes
 *    if the note was edited, archived, trashed, or deleted mid-flight.
 */
export const syncNoteChunksById = async (
  noteId,
  {
    embedFn = defaultEmbed,
    batchSize,
    config = getRagWorkerConfig(),
  } = {}
) => {
  const effectiveBatchSize = batchSize || config.batchSize;

  const note = await Note.findById(noteId).lean();
  if (!note || !isNoteIndexable(note)) {
    await removeNoteChunks(noteId);
    return { status: 'removed', chunkCount: 0 };
  }

  const hashBefore = computeNoteContentHash(note, EMBEDDING_MODEL);
  const chunks = chunkNote(note);

  if (chunks.length === 0) {
    await NoteChunk.deleteMany({ noteId: note._id, user: note.user });
    await clearJobIfUnchanged(note._id, hashBefore);
    return { status: 'empty', chunkCount: 0 };
  }

  const existingChunks = await NoteChunk.find({ noteId: note._id, user: note.user })
    .select('contentHash model chunkIndex')
    .lean();

  const alreadySynced =
    existingChunks.length === chunks.length &&
    existingChunks.every(
      (c) => c.contentHash === hashBefore && c.model === EMBEDDING_MODEL
    );

  if (alreadySynced) {
    await clearJobIfUnchanged(note._id, hashBefore);
    return { status: 'unchanged', chunkCount: existingChunks.length };
  }

  // Embed in configurable batches (fail fast on 429 so jobs stay pending with backoff)
  const embeddings = [];
  for (let i = 0; i < chunks.length; i += effectiveBatchSize) {
    const batchTexts = chunks.slice(i, i + effectiveBatchSize).map((c) => c.text);
    const batchVectors = await embedFn(batchTexts, 'document', {
      maxRetries: 0,
      waitForBudget: false,
    });
    embeddings.push(...batchVectors);
  }

  // Prevent stale writes: re-read the note right after embedding responds
  const latestNote = await Note.findById(noteId).lean();
  if (!latestNote || !isNoteIndexable(latestNote)) {
    await removeNoteChunks(noteId);
    return { status: 'stale_removed', chunkCount: 0 };
  }

  const hashAfter = computeNoteContentHash(latestNote, EMBEDDING_MODEL);
  if (
    hashAfter !== hashBefore ||
    String(latestNote.user) !== String(note.user)
  ) {
    await requeueForNewerHash(latestNote._id, latestNote.user, hashAfter);
    return { status: 'stale_edited', chunkCount: 0 };
  }

  // Replace chunks safely via upsert + prune trailing indices
  const ops = chunks.map((chunk, idx) => ({
    updateOne: {
      filter: {
        user: latestNote.user,
        noteId: latestNote._id,
        chunkIndex: chunk.chunkIndex,
      },
      update: {
        $set: {
          text: chunk.text,
          embedding: embeddings[idx],
          contentHash: hashAfter,
          model: EMBEDDING_MODEL,
        },
      },
      upsert: true,
    },
  }));

  await NoteChunk.bulkWrite(ops);
  await NoteChunk.deleteMany({
    user: latestNote.user,
    noteId: latestNote._id,
    chunkIndex: { $gte: chunks.length },
  });
  await clearJobIfUnchanged(latestNote._id, hashAfter);

  return { status: 'indexed', chunkCount: chunks.length };
};

/**
 * Durably persists a pending sync job BEFORE the HTTP response returns.
 * Never awaits embedding calls and never throws into note save routes.
 */
export const enqueueNoteIndex = async (
  note,
  { triggerBackground = process.env.NODE_ENV !== 'test' } = {}
) => {
  if (!note?._id || !note?.user) return null;

  if (!isNoteIndexable(note)) {
    try {
      await removeNoteChunks(note._id, note.user);
    } catch (err) {
      console.warn('RAG chunk cleanup warning:', err.message);
    }
    return null;
  }

  const expectedHash = computeNoteContentHash(note, EMBEDDING_MODEL);
  let job = null;

  try {
    job = await RagSyncJob.findOneAndUpdate(
      { noteId: note._id },
      {
        $set: {
          user: note.user,
          status: 'pending',
          expectedHash,
          nextRetryAt: new Date(),
          lastError: '',
          lockedAt: null,
        },
      },
      { upsert: true, returnDocument: 'after' }
    );
  } catch (err) {
    console.warn(`Could not enqueue RAG sync job for note ${note._id}:`, err.message);
    return null;
  }

  if (triggerBackground && isEmbeddingConfigured()) {
    setImmediate(() => {
      processPendingRagJobs().catch((err) =>
        console.warn('Background RAG sync tick warning:', err.message)
      );
    });
  }

  return job;
};

/**
 * Processes due pending RagSyncJob records with throttling and 429 backoff.
 * Reclaims stale 'processing' locks if a previous process crashed.
 */
export const processPendingRagJobs = async ({
  embedFn = defaultEmbed,
  config = getRagWorkerConfig(),
  sleep = defaultSleep,
  forceRunWithoutKey = false,
} = {}) => {
  if (workerRunning) return { processed: 0, skipped: 'busy' };
  if (!forceRunWithoutKey && !isEmbeddingConfigured()) {
    return { processed: 0, skipped: 'unconfigured' };
  }
  if (Date.now() < nextAllowedEmbedAt) {
    return { processed: 0, skipped: 'throttled' };
  }

  workerRunning = true;
  const stats = { processed: 0, indexed: 0, removed: 0, unchanged: 0, stale: 0, deferred: 0 };

  try {
    const staleBefore = new Date(Date.now() - config.staleLockMs);

    for (let i = 0; i < config.maxJobsPerRun; i += 1) {
      const waitMs = nextAllowedEmbedAt - Date.now();
      if (waitMs > 0) {
        if (i === 0) break;
        await sleep(waitMs);
      }

      const now = new Date();
      const job = await RagSyncJob.findOneAndUpdate(
        {
          $or: [
            { status: 'pending', nextRetryAt: { $lte: now } },
            { status: 'processing', lockedAt: { $lte: staleBefore } },
          ],
        },
        {
          $set: { status: 'processing', lockedAt: now },
        },
        { sort: { nextRetryAt: 1, updatedAt: 1 }, returnDocument: 'after' }
      );

      if (!job) break;

      stats.processed += 1;
      const attemptNum = (job.attempts || 0) + 1;

      try {
        const result = await syncNoteChunksById(job.noteId, { embedFn, config });
        if (result.status === 'indexed') {
          stats.indexed += 1;
          nextAllowedEmbedAt = Date.now() + config.minIntervalMs;
        } else if (result.status === 'removed' || result.status === 'empty') {
          stats.removed += 1;
        } else if (result.status === 'unchanged') {
          stats.unchanged += 1;
        } else {
          stats.stale += 1;
        }
      } catch (err) {
        stats.deferred += 1;
        const isRateLimited = isEmbeddingRateLimitError(err);
        const delayMs = computeRetryDelayMs(err, attemptNum, config);
        nextAllowedEmbedAt = Math.max(
          nextAllowedEmbedAt,
          Date.now() + (isRateLimited ? delayMs : config.minIntervalMs)
        );

        // Rate-limit (429) errors always stay 'pending' so jobs resume once quota resets
        const nextStatus =
          !isRateLimited && attemptNum >= config.maxAttempts ? 'failed' : 'pending';
        await RagSyncJob.updateOne(
          { _id: job._id },
          {
            $set: {
              status: nextStatus,
              attempts: attemptNum,
              lastError: String(err?.message || 'Embedding failed').slice(0, 500),
              nextRetryAt: new Date(Date.now() + delayMs),
              lockedAt: null,
            },
          }
        );

        // Stop remaining jobs in this tick if rate-limited
        if (isRateLimited) break;
      }
    }
  } finally {
    workerRunning = false;
  }

  return stats;
};

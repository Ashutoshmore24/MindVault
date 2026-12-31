import dotenv from 'dotenv';
import mongoose from 'mongoose';
import Note from '../src/models/Note.js';
import NoteChunk from '../src/models/NoteChunk.js';
import {
  EMBEDDING_MODEL,
  embed as defaultEmbed,
  isEmbeddingConfigured,
} from '../src/utils/embed.js';
import {
  chunkNote,
  computeNoteContentHash,
  isNoteIndexable,
} from '../src/utils/chunker.js';
import { removeNoteChunks } from '../src/utils/ragSync.js';
import RagSyncJob from '../src/models/RagSyncJob.js';

dotenv.config();

const parseArgs = (argv) => {
  const args = {
    batchSize: Number.parseInt(process.env.GEMINI_EMBED_BATCH_SIZE || '16', 10),
    rpm: Number.parseInt(process.env.RAG_WORKER_MAX_RPM || '30', 10),
    maxRetries: Number.parseInt(process.env.GEMINI_EMBED_MAX_RETRIES || '5', 10),
    baseDelayMs: Number.parseInt(process.env.GEMINI_EMBED_BASE_RETRY_MS || '20000', 10),
    limit: 0,
    userId: '',
    dryRun: false,
  };

  for (const raw of argv) {
    if (raw === '--dry-run') args.dryRun = true;
    else if (raw.startsWith('--batch-size=')) args.batchSize = Number.parseInt(raw.split('=')[1], 10);
    else if (raw.startsWith('--rpm=')) args.rpm = Number.parseInt(raw.split('=')[1], 10);
    else if (raw.startsWith('--max-retries=')) args.maxRetries = Number.parseInt(raw.split('=')[1], 10);
    else if (raw.startsWith('--limit=')) args.limit = Number.parseInt(raw.split('=')[1], 10);
    else if (raw.startsWith('--user=')) args.userId = raw.split('=')[1].trim();
  }

  args.batchSize = Math.max(1, args.batchSize || 16);
  args.rpm = Math.max(1, args.rpm || 30);
  args.maxRetries = Math.max(0, Number.isFinite(args.maxRetries) ? args.maxRetries : 5);
  args.baseDelayMs = Math.max(1000, args.baseDelayMs || 20000);
  return args;
};

const defaultSleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const runBackfill = async ({
  batchSize = 16,
  rpm = 30,
  maxRetries = 5,
  baseDelayMs = 20000,
  limit = 0,
  userId = '',
  dryRun = false,
  embedFn = defaultEmbed,
  sleep = defaultSleep,
} = {}) => {
  const minItemIntervalMs = Math.ceil(60000 / Math.max(1, rpm));
  const query = {
    user: { $exists: true, $ne: null },
    isDeleted: { $ne: true },
    isArchived: { $ne: true },
  };
  if (userId) {
    query.user = new mongoose.Types.ObjectId(userId);
  }

  const cursor = Note.find(query)
    .select('title content tags user isDeleted isArchived')
    .sort({ updatedAt: -1 });
  if (limit > 0) cursor.limit(limit);

  const notes = await cursor.lean();
  const stats = {
    scanned: notes.length,
    skippedUnchanged: 0,
    skippedEmpty: 0,
    indexedNotes: 0,
    embeddedChunks: 0,
    apiCalls: 0,
    staleSkipped: 0,
    failedNotes: 0,
    dryRun,
  };

  let lastCallAt = 0;
  let lastBatchItems = 0;

  const throttle = async (nextItems) => {
    const requiredWait = lastCallAt + Math.max(1, lastBatchItems) * minItemIntervalMs - Date.now();
    if (lastCallAt > 0 && requiredWait > 0) {
      await sleep(requiredWait);
    }
    lastCallAt = Date.now();
    lastBatchItems = nextItems;
  };

  for (const note of notes) {
    const hashBefore = computeNoteContentHash(note, EMBEDDING_MODEL);
    const chunks = chunkNote(note);

    if (chunks.length === 0) {
      stats.skippedEmpty += 1;
      if (!dryRun) await removeNoteChunks(note._id, note.user);
      continue;
    }

    const existing = await NoteChunk.find({ noteId: note._id, user: note.user })
      .select('contentHash model')
      .lean();

    const unchanged =
      existing.length === chunks.length &&
      existing.every((c) => c.contentHash === hashBefore && c.model === EMBEDDING_MODEL);

    if (unchanged) {
      stats.skippedUnchanged += 1;
      continue;
    }

    if (dryRun) {
      stats.indexedNotes += 1;
      stats.embeddedChunks += chunks.length;
      continue;
    }

    try {
      const vectors = [];
      for (let i = 0; i < chunks.length; i += batchSize) {
        const batchTexts = chunks.slice(i, i + batchSize).map((c) => c.text);
        await throttle(batchTexts.length);
        stats.apiCalls += 1;
        const batchVectors = await embedFn(batchTexts, 'document', {
          maxRetries,
          baseDelayMs,
          waitForBudget: true,
          sleep,
        });
        vectors.push(...batchVectors);
      }

      // Re-read before writing to prevent stale overwrites during backfill
      const latest = await Note.findById(note._id).lean();
      if (!latest || !isNoteIndexable(latest)) {
        await removeNoteChunks(note._id);
        stats.staleSkipped += 1;
        continue;
      }

      const hashAfter = computeNoteContentHash(latest, EMBEDDING_MODEL);
      if (hashAfter !== hashBefore || String(latest.user) !== String(note.user)) {
        stats.staleSkipped += 1;
        await RagSyncJob.findOneAndUpdate(
          { noteId: latest._id },
          {
            $set: {
              user: latest.user,
              status: 'pending',
              expectedHash: hashAfter,
              nextRetryAt: new Date(),
              lockedAt: null,
            },
          },
          { upsert: true }
        );
        continue;
      }

      const ops = chunks.map((chunk, idx) => ({
        updateOne: {
          filter: {
            user: latest.user,
            noteId: latest._id,
            chunkIndex: chunk.chunkIndex,
          },
          update: {
            $set: {
              text: chunk.text,
              embedding: vectors[idx],
              contentHash: hashAfter,
              model: EMBEDDING_MODEL,
            },
          },
          upsert: true,
        },
      }));

      await NoteChunk.bulkWrite(ops);
      await NoteChunk.deleteMany({
        user: latest.user,
        noteId: latest._id,
        chunkIndex: { $gte: chunks.length },
      });
      await RagSyncJob.deleteOne({
        noteId: latest._id,
        $or: [{ expectedHash: hashAfter }, { expectedHash: '' }],
      });

      stats.indexedNotes += 1;
      stats.embeddedChunks += chunks.length;
    } catch (err) {
      stats.failedNotes += 1;
      console.error(`Failed to backfill note ${note._id}: ${err.message}`);
    }
  }

  return stats;
};

const isDirectRun =
  process.argv[1] &&
  import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop());

if (isDirectRun) {
  const opts = parseArgs(process.argv.slice(2));
  if (!opts.dryRun && !isEmbeddingConfigured()) {
    console.error('GEMINI_API_KEY is not set. Aborting backfill.');
    process.exit(1);
  }
  if (!process.env.MONGO_URL) {
    console.error('MONGO_URL is not set. Aborting backfill.');
    process.exit(1);
  }

  mongoose
    .connect(process.env.MONGO_URL)
    .then(async () => {
      console.log(
        `Starting backfill (dryRun=${opts.dryRun}, batchSize=${opts.batchSize}, rpm=${opts.rpm}, maxRetries=${opts.maxRetries})...`
      );
      const result = await runBackfill(opts);
      console.log('Backfill complete:', result);
      await mongoose.disconnect();
    })
    .catch(async (err) => {
      console.error('Backfill failed:', err.message);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    });
}

import { GoogleGenAI } from '@google/genai';
import mongoose from 'mongoose';

export const EMBEDDING_MODEL = 'gemini-embedding-2';
export const EMBEDDING_DIMENSIONS = 512;

const DEFAULT_TIMEOUT_MS = 15000;
const MINUTE_WINDOW_MS = 60 * 1000;
const DAY_BUCKET_TTL_MS = 48 * 60 * 60 * 1000;
const QUOTA_COLLECTION = 'rag_provider_quota';

let cachedClient = null;
let cachedKey = '';
let quotaIndexEnsured = false;

// In-process rolling 60s windows (item count & estimated tokens) and Pacific-day RPD counter
let minuteEvents = []; // Array<{ at: number, items: number, tokens: number }>
let dailyState = { dateKey: '', items: 0 };

const parsePositiveInt = (raw, fallback) => {
  const n = Number.parseInt(String(raw ?? '').trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
};

export const isEmbeddingConfigured = () => Boolean(process.env.GEMINI_API_KEY?.trim());

export class EmbeddingError extends Error {
  constructor(message, { status = 500, retryAfterMs = null, retryable = false } = {}) {
    super(message);
    this.name = 'EmbeddingError';
    this.status = status;
    this.statusCode = status === 429 ? 429 : status >= 500 ? 502 : status;
    this.retryAfterMs = retryAfterMs;
    this.retryable = retryable;
  }
}

export const isEmbeddingRateLimitError = (error) => {
  if (!error) return false;
  if (error.status === 429 || error.statusCode === 429 || error.code === 429) return true;
  const msg = String(error.message || '');
  return /\b429\b|RESOURCE_EXHAUSTED|rate[\s_-]?limit|quota exceeded/i.test(msg);
};

export const parseRetryAfterMs = (headerValue, nowMs = Date.now()) => {
  if (headerValue === undefined || headerValue === null) return null;
  const trimmed = String(headerValue).trim();
  if (!trimmed) return null;

  // Numeric seconds or protobuf Duration string like "45s" / "12.5s"
  const secondsMatch = trimmed.match(/^(\d+(?:\.\d+)?)s?$/i);
  if (secondsMatch) {
    const seconds = Number(secondsMatch[1]);
    if (Number.isFinite(seconds) && seconds >= 0) {
      return Math.ceil(seconds * 1000);
    }
  }

  const parsedDate = Date.parse(trimmed);
  if (Number.isFinite(parsedDate)) {
    return Math.max(0, parsedDate - nowMs);
  }

  return null;
};

const extractSdkRetryAfterMs = (error, nowMs = Date.now()) => {
  if (!error) return null;
  const headerVal =
    error.headers?.get?.('retry-after') ??
    error.response?.headers?.get?.('retry-after') ??
    error.retryAfter;
  const fromHeader = parseRetryAfterMs(headerVal, nowMs);
  if (fromHeader !== null) return fromHeader;

  const details = Array.isArray(error.errorDetails)
    ? error.errorDetails
    : Array.isArray(error.details)
      ? error.details
      : [];
  for (const detail of details) {
    if (detail?.retryDelay) {
      const fromDetail = parseRetryAfterMs(detail.retryDelay, nowMs);
      if (fromDetail !== null) return fromDetail;
    }
  }

  const msg = String(error.message || '');
  const retryInMatch = msg.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (retryInMatch) {
    return Math.ceil(Number(retryInMatch[1]) * 1000);
  }

  return null;
};

const extractErrorStatus = (error) => {
  if (!error) return 500;
  if (Number.isInteger(error.status)) return error.status;
  if (Number.isInteger(error.statusCode)) return error.statusCode;
  if (Number.isInteger(error.code)) return error.code;
  if (isEmbeddingRateLimitError(error)) return 429;
  return 503;
};

export const estimateEmbeddingTokens = (text = '') =>
  Math.max(1, Math.ceil(String(text || '').length / 4));

/**
 * Formats text for Gemini Embedding 2 retrieval (no task_type parameter):
 * - document: "title: <title> | text: <body>"
 * - search:   "task: search result | query: <query>"
 * - query:    "task: question answering | query: <query>"
 */
export const formatEmbeddingInput = (text, inputType = 'query') => {
  const raw = String(text ?? '').trim();
  if (inputType === 'document') {
    const titleMatch = raw.match(/^Title:\s*([^\n]+)\n(?:Tags:\s*([^\n]+)\n)?\s*([\s\S]*)$/);
    if (titleMatch) {
      const title = titleMatch[1].trim() || 'none';
      const tags = titleMatch[2]?.trim();
      const body = titleMatch[3]?.trim();
      const combined = [tags ? `Tags: ${tags}` : '', body].filter(Boolean).join('\n\n') || title;
      return `title: ${title} | text: ${combined}`;
    }
    return `title: none | text: ${raw}`;
  }
  if (inputType === 'search') {
    return `task: search result | query: ${raw}`;
  }
  return `task: question answering | query: ${raw}`;
};

export const getEmbeddingRateLimits = () => {
  // Defaults stay safely below Gemini Embedding 2 free limits: 100 RPM, 30K TPM, 1,000 RPD.
  // Because Gemini Developer API free tier can count each batchEmbedContents item toward
  // RPM/RPD, every input item is counted individually against RPM and daily RPD.
  const maxRpm = parsePositiveInt(process.env.GEMINI_EMBED_MAX_RPM, 80);
  const maxTpm = parsePositiveInt(process.env.GEMINI_EMBED_MAX_TPM, 24000);
  const maxRpd = parsePositiveInt(process.env.GEMINI_EMBED_MAX_RPD, 850);
  const rawBatch = parsePositiveInt(process.env.GEMINI_EMBED_BATCH_SIZE, 16);
  const maxBatchSize = Math.max(1, Math.min(rawBatch, maxRpm, 100));
  return { maxRpm, maxTpm, maxRpd, maxBatchSize };
};

export const getPacificDateKey = (nowMs = Date.now()) => {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(new Date(nowMs)); // YYYY-MM-DD
};

export const msUntilNextPacificMidnight = (nowMs = Date.now()) => {
  const today = getPacificDateKey(nowMs);
  // Step forward in 15-minute increments up to 26 hours to handle DST cleanly without extra deps
  const stepMs = 15 * 60 * 1000;
  for (let probe = nowMs + stepMs; probe <= nowMs + 26 * 60 * 60 * 1000; probe += stepMs) {
    if (getPacificDateKey(probe) !== today) {
      return Math.max(60 * 1000, probe - nowMs);
    }
  }
  return 60 * 60 * 1000;
};

export const resetEmbeddingQuotaStateForTests = () => {
  minuteEvents = [];
  dailyState = { dateKey: '', items: 0 };
  cachedClient = null;
  cachedKey = '';
  quotaIndexEnsured = false;
};

const pruneMinuteEvents = (nowMs) => {
  const cutoff = nowMs - MINUTE_WINDOW_MS;
  minuteEvents = minuteEvents.filter((e) => e.at > cutoff);
};

const getMinuteTotals = (nowMs) => {
  pruneMinuteEvents(nowMs);
  return minuteEvents.reduce(
    (acc, e) => ({ items: acc.items + e.items, tokens: acc.tokens + e.tokens }),
    { items: 0, tokens: 0 }
  );
};

const ensureDailyCounter = (nowMs) => {
  const dateKey = getPacificDateKey(nowMs);
  if (dailyState.dateKey !== dateKey) {
    dailyState = { dateKey, items: 0 };
  }
  return dateKey;
};

const tryReserveDbDailyQuota = async (dateKey, items, maxRpd, nowMs) => {
  if (mongoose.connection.readyState !== 1) return { persisted: false, allowed: true };
  try {
    const col = mongoose.connection.collection(QUOTA_COLLECTION);
    if (!quotaIndexEnsured) {
      quotaIndexEnsured = true;
      await col.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }).catch(() => {});
    }
    const id = `${EMBEDDING_MODEL}:${dateKey}`;
    const expiresAt = new Date(nowMs + DAY_BUCKET_TTL_MS);

    await col.updateOne(
      { _id: id },
      { $setOnInsert: { count: 0, model: EMBEDDING_MODEL, dateKey, expiresAt } },
      { upsert: true }
    );

    const updated = await col.findOneAndUpdate(
      { _id: id, count: { $lte: Math.max(0, maxRpd - items) } },
      { $inc: { count: items }, $set: { expiresAt } },
      { returnDocument: 'after' }
    );

    const doc = updated?.value ?? updated;
    if (!doc || typeof doc.count !== 'number') {
      return { persisted: true, allowed: false };
    }
    dailyState = { dateKey, items: Math.max(dailyState.items, doc.count) };
    return { persisted: true, allowed: true };
  } catch (err) {
    console.warn('Embedding daily quota persistence warning:', err.message);
    return { persisted: false, allowed: true };
  }
};

const computeWindowWaitMs = (items, tokens, limits, nowMs) => {
  pruneMinuteEvents(nowMs);
  const current = getMinuteTotals(nowMs);
  if (current.items + items <= limits.maxRpm && current.tokens + tokens <= limits.maxTpm) {
    return 0;
  }

  let freedItems = 0;
  let freedTokens = 0;
  const sorted = [...minuteEvents].sort((a, b) => a.at - b.at);
  for (const ev of sorted) {
    freedItems += ev.items;
    freedTokens += ev.tokens;
    const remItems = current.items - freedItems + items;
    const remTokens = current.tokens - freedTokens + tokens;
    if (remItems <= limits.maxRpm && remTokens <= limits.maxTpm) {
      return Math.max(50, ev.at + MINUTE_WINDOW_MS - nowMs);
    }
  }

  return MINUTE_WINDOW_MS;
};

const defaultSleep = (ms) =>
  new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    timer.unref?.();
  });

/**
 * Reserves RPM (item count), TPM (estimated tokens), and Pacific-day RPD (item count)
 * strictly below the configured Gemini Embedding 2 free limits.
 */
export const reserveEmbeddingQuota = async ({
  items,
  tokens,
  waitForBudget = false,
  sleep = defaultSleep,
  nowFn = Date.now,
  limits = getEmbeddingRateLimits(),
  useDbQuota = true,
}) => {
  if (items <= 0) return;

  // eslint-disable-next-line no-constant-condition
  while (true) {
    const nowMs = nowFn();
    const dateKey = ensureDailyCounter(nowMs);

    if (items > limits.maxRpm || tokens > limits.maxTpm) {
      throw new EmbeddingError(
        `Embedding request exceeds configured per-minute limit (${items}/${limits.maxRpm} items, ${tokens}/${limits.maxTpm} tokens).`,
        { status: 429, retryAfterMs: MINUTE_WINDOW_MS, retryable: false }
      );
    }

    if (dailyState.items + items > limits.maxRpd) {
      throw new EmbeddingError(
        `Daily Gemini embedding quota reached (${limits.maxRpd} items/day safety cap). Try again after midnight Pacific time.`,
        { status: 429, retryAfterMs: msUntilNextPacificMidnight(nowMs), retryable: true }
      );
    }

    const waitMs = computeWindowWaitMs(items, tokens, limits, nowMs);
    if (waitMs > 0) {
      if (!waitForBudget) {
        throw new EmbeddingError(
          'Gemini embedding rate limit reached locally. Please wait a moment and try again.',
          { status: 429, retryAfterMs: waitMs, retryable: true }
        );
      }
      await sleep(waitMs);
      continue;
    }

    if (useDbQuota) {
      const dbRes = await tryReserveDbDailyQuota(dateKey, items, limits.maxRpd, nowMs);
      if (dbRes.persisted && !dbRes.allowed) {
        throw new EmbeddingError(
          `Daily Gemini embedding quota reached (${limits.maxRpd} items/day safety cap). Try again after midnight Pacific time.`,
          { status: 429, retryAfterMs: msUntilNextPacificMidnight(nowMs), retryable: true }
        );
      }
      if (!dbRes.persisted) {
        dailyState.items += items;
      }
    } else {
      dailyState.items += items;
    }

    minuteEvents.push({ at: nowMs, items, tokens });
    return;
  }
};

const getDefaultClient = () => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new EmbeddingError('Gemini API key is not configured (GEMINI_API_KEY).', {
      status: 503,
      retryable: false,
    });
  }
  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({ apiKey });
    cachedKey = apiKey;
  }
  return cachedClient;
};

/**
 * Embeds text items using Gemini Embedding 2 (512 dims, unit-normalized) via
 * @google/genai `models.embedContent`, wrapping each item in its own Content object
 * so the API calls `batchEmbedContents` and returns one vector per input item.
 *
 * Counts every item individually against RPM/RPD and estimated tokens against TPM.
 */
export async function embed(
  texts,
  inputType = 'query',
  {
    maxRetries = 0,
    baseDelayMs = 20000,
    maxDelayMs = 120000,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    waitForBudget = false,
    useDbQuota = true,
    limits = getEmbeddingRateLimits(),
    client = null,
    embedContentFn = null,
    sleep = defaultSleep,
    nowFn = Date.now,
  } = {}
) {
  if (!Array.isArray(texts) || texts.length === 0) {
    return [];
  }

  const doEmbed =
    embedContentFn ||
    ((params) => (client || getDefaultClient()).models.embedContent(params));

  if (!embedContentFn && !client) {
    // Ensure key check fails fast before reserving quota
    getDefaultClient();
  }

  const formattedTexts = texts.map((text) => formatEmbeddingInput(text, inputType));
  const allVectors = [];

  for (let offset = 0; offset < formattedTexts.length; offset += limits.maxBatchSize) {
    const batch = formattedTexts.slice(offset, offset + limits.maxBatchSize);
    const batchTokens = batch.reduce((sum, item) => sum + estimateEmbeddingTokens(item), 0);

    let attempt = 0;
    // eslint-disable-next-line no-constant-condition
    while (true) {
      await reserveEmbeddingQuota({
        items: batch.length,
        tokens: batchTokens,
        waitForBudget,
        sleep,
        nowFn,
        limits,
        useDbQuota,
      });

      let response;
      try {
        response = await doEmbed({
          model: EMBEDDING_MODEL,
          // Wrap each item in a Content object so Gemini returns separate vectors (never aggregated)
          contents: batch.map((text) => ({ parts: [{ text }] })),
          config: {
            outputDimensionality: EMBEDDING_DIMENSIONS,
            httpOptions: { timeout: timeoutMs },
          },
        });
      } catch (rawErr) {
        const status = extractErrorStatus(rawErr);
        const retryAfterMs = extractSdkRetryAfterMs(rawErr, nowFn());
        const retryable = status === 429 || status >= 500 || isEmbeddingRateLimitError(rawErr);
        const err = new EmbeddingError(
          status === 429
            ? 'Gemini embedding rate limit exceeded (429).'
            : `Gemini embedding request failed (${status}): ${rawErr.message || 'unknown error'}`,
          { status, retryAfterMs, retryable }
        );

        if (!retryable || attempt >= maxRetries) {
          throw err;
        }

        const backoff = Math.min(maxDelayMs, baseDelayMs * 2 ** attempt);
        const waitMs =
          retryAfterMs !== null ? Math.max(retryAfterMs, 1000) : backoff;
        attempt += 1;
        await sleep(waitMs);
        continue;
      }

      const embeddings = Array.isArray(response?.embeddings) ? response.embeddings : [];
      const vectors = embeddings.map((e) => e?.values);

      if (
        vectors.length !== batch.length ||
        vectors.some(
          (v) =>
            !Array.isArray(v) ||
            v.length !== EMBEDDING_DIMENSIONS ||
            v.some((n) => typeof n !== 'number' || !Number.isFinite(n))
        )
      ) {
        throw new EmbeddingError(
          'Gemini returned invalid embedding dimensions or count.',
          { status: 502, retryable: false }
        );
      }

      allVectors.push(...vectors);
      break;
    }
  }

  return allVectors;
}

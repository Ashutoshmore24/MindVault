import crypto from 'node:crypto';
import PolicyChunk from '../models/PolicyChunk.js';
import { PRIVACY_SECTIONS } from '../../../frontend/src/data/privacyContent.js';
import {
  EMBEDDING_DIMENSIONS,
  EMBEDDING_MODEL,
  embed as defaultEmbed,
  isEmbeddingConfigured,
} from './embed.js';

// In-process cache to avoid re-reading MongoDB on every Ask call when unchanged
let memoryCache = {
  model: '',
  fingerprint: '',
  chunks: [],
};

export const resetPolicyCacheForTests = () => {
  memoryCache = { model: '', fingerprint: '', chunks: [] };
};

export const renderPolicyBlockText = (block) => {
  if (!block || typeof block !== 'object') return '';
  if (block.type === 'p') return String(block.text || '').trim();
  if (block.type === 'ul' && Array.isArray(block.items)) {
    return block.items.map((item) => `- ${String(item || '').trim()}`).join('\n');
  }
  if (block.type === 'table') {
    const header = Array.isArray(block.headers) ? block.headers.join(' | ') : '';
    const rows = Array.isArray(block.rows)
      ? block.rows.map((r) => (Array.isArray(r) ? r.join(' | ') : '')).filter(Boolean)
      : [];
    return [header, ...rows].filter(Boolean).join('\n');
  }
  if (block.type === 'callout') {
    return [block.title, block.text].map((s) => String(s || '').trim()).filter(Boolean).join(': ');
  }
  if (block.type === 'contact') {
    return `${String(block.prefix || '')}${String(block.email || '')}`.trim();
  }
  return '';
};

export const buildPolicySectionChunks = (
  sections = PRIVACY_SECTIONS,
  model = EMBEDDING_MODEL
) => {
  return (Array.isArray(sections) ? sections : [])
    .filter((s) => s && s.id && s.title && Array.isArray(s.blocks))
    .map((section) => {
      const body = section.blocks
        .map(renderPolicyBlockText)
        .filter(Boolean)
        .join('\n\n');
      const text = `Title: Privacy Policy — ${section.title}\n\n${body}`;
      const contentHash = crypto
        .createHash('sha256')
        .update(JSON.stringify({ model, sectionId: section.id, title: section.title, text }))
        .digest('hex');

      return {
        sectionId: String(section.id),
        chunkIndex: 0,
        title: String(section.title),
        url: `/privacy#${section.id}`,
        text,
        contentHash,
        model,
      };
    });
};

const computeFingerprint = (chunks) =>
  crypto
    .createHash('sha256')
    .update(chunks.map((c) => `${c.sectionId}:${c.contentHash}:${c.model}`).join('|'))
    .digest('hex');

export const cosineSimilarity = (a, b) => {
  if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length || a.length === 0) {
    return 0;
  }
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i += 1) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  const denom = Math.sqrt(normA) * Math.sqrt(normB);
  return denom > 0 ? dot / denom : 0;
};

/**
 * Matches MongoDB Atlas Vector Search's `cosine` score scale: (1 + cosine) / 2 in [0, 1],
 * so policy scores compare directly with Atlas note scores and RAG_MIN_SCORE.
 */
export const atlasCosineScore = (a, b) => (1 + cosineSimilarity(a, b)) / 2;

/**
 * Syncs Privacy Policy sections into the separate `policychunks` collection.
 * Re-embeds ONLY sections whose text or active embedding model changed.
 * Removes stale sections that no longer exist in privacyContent.js.
 */
export const syncPolicyChunks = async ({
  sections = PRIVACY_SECTIONS,
  embedFn = defaultEmbed,
  waitForBudget = false,
  maxRetries = 0,
} = {}) => {
  const desired = buildPolicySectionChunks(sections, EMBEDDING_MODEL);
  const fingerprint = computeFingerprint(desired);

  if (
    memoryCache.model === EMBEDDING_MODEL &&
    memoryCache.fingerprint === fingerprint &&
    memoryCache.chunks.length === desired.length
  ) {
    return { status: 'cached', chunks: memoryCache.chunks, embeddedCount: 0 };
  }

  const existing = await PolicyChunk.find({}).lean();
  const existingBySection = new Map(
    existing.map((doc) => [`${doc.sectionId}:${doc.chunkIndex ?? 0}`, doc])
  );

  const desiredKeys = new Set(desired.map((c) => `${c.sectionId}:${c.chunkIndex}`));
  const staleIds = existing
    .filter((doc) => !desiredKeys.has(`${doc.sectionId}:${doc.chunkIndex ?? 0}`))
    .map((doc) => doc._id)
    .filter(Boolean);

  if (staleIds.length > 0) {
    await PolicyChunk.deleteMany({ _id: { $in: staleIds } });
  }

  const toEmbed = desired.filter((chunk) => {
    const prev = existingBySection.get(`${chunk.sectionId}:${chunk.chunkIndex}`);
    return (
      !prev ||
      prev.contentHash !== chunk.contentHash ||
      prev.model !== EMBEDDING_MODEL ||
      !Array.isArray(prev.embedding) ||
      prev.embedding.length !== EMBEDDING_DIMENSIONS
    );
  });

  if (toEmbed.length > 0) {
    if (embedFn === defaultEmbed && !isEmbeddingConfigured()) {
      const err = new Error('Gemini API key is not configured (GEMINI_API_KEY).');
      err.statusCode = 503;
      throw err;
    }

    const vectors = await embedFn(
      toEmbed.map((c) => c.text),
      'document',
      { waitForBudget, maxRetries }
    );

    const ops = toEmbed.map((chunk, idx) => ({
      updateOne: {
        filter: { sectionId: chunk.sectionId, chunkIndex: chunk.chunkIndex },
        update: {
          $set: {
            title: chunk.title,
            url: chunk.url,
            text: chunk.text,
            embedding: vectors[idx],
            contentHash: chunk.contentHash,
            model: EMBEDDING_MODEL,
          },
        },
        upsert: true,
      },
    }));

    await PolicyChunk.bulkWrite(ops);

    toEmbed.forEach((chunk, idx) => {
      existingBySection.set(`${chunk.sectionId}:${chunk.chunkIndex}`, {
        ...chunk,
        embedding: vectors[idx],
      });
    });
  }

  const activeChunks = desired
    .map((chunk) => existingBySection.get(`${chunk.sectionId}:${chunk.chunkIndex}`))
    .filter(
      (doc) =>
        doc &&
        doc.model === EMBEDDING_MODEL &&
        Array.isArray(doc.embedding) &&
        doc.embedding.length === EMBEDDING_DIMENSIONS
    );

  memoryCache = {
    model: EMBEDDING_MODEL,
    fingerprint,
    chunks: activeChunks,
  };

  return {
    status: toEmbed.length > 0 ? 'synced' : 'unchanged',
    chunks: activeChunks,
    embeddedCount: toEmbed.length,
    removedCount: staleIds.length,
  };
};

/**
 * Scores cached Privacy Policy chunks directly in Node (no extra Atlas Vector index).
 * Only compares vectors created by the active EMBEDDING_MODEL.
 */
export const searchPolicyChunksByVector = async ({
  queryVector,
  limit = 5,
  minScore = 0.81,
  sections = PRIVACY_SECTIONS,
  embedFn = defaultEmbed,
} = {}) => {
  if (!Array.isArray(queryVector) || queryVector.length !== EMBEDDING_DIMENSIONS) {
    return [];
  }

  const { chunks } = await syncPolicyChunks({
    sections,
    embedFn,
    waitForBudget: false,
    maxRetries: 0,
  });

  return chunks
    .filter(
      (doc) =>
        doc.model === EMBEDDING_MODEL &&
        Array.isArray(doc.embedding) &&
        doc.embedding.length === EMBEDDING_DIMENSIONS
    )
    .map((doc) => ({
      sourceType: 'policy',
      sectionId: doc.sectionId,
      sectionTitle: doc.title,
      title: 'Privacy Policy',
      url: doc.url || `/privacy#${doc.sectionId}`,
      chunkIndex: doc.chunkIndex ?? 0,
      model: doc.model,
      text: doc.text,
      score: atlasCosineScore(queryVector, doc.embedding),
    }))
    .filter((hit) => (typeof minScore === 'number' ? hit.score >= minScore : true))
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, limit));
};

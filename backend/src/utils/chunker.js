import crypto from 'node:crypto';
import { EMBEDDING_MODEL } from './embed.js';

export const CHARS_PER_TOKEN = 4;
export const TARGET_MIN_TOKENS = 300;
export const TARGET_MAX_TOKENS = 500;

export const estimateTokens = (text = '') => Math.ceil(String(text).length / CHARS_PER_TOKEN);

export const normalizeNoteTags = (tags) =>
  Array.isArray(tags)
    ? [...new Set(tags.map((t) => String(t ?? '').trim().toLowerCase()).filter(Boolean))].sort()
    : [];

export const isNoteIndexable = (note) =>
  Boolean(note && note._id && note.user && !note.isDeleted && !note.isArchived);

/**
 * Deterministic SHA-256 hash covering title, content, sorted lowercase tags, and model.
 * Any meaningful change to chunk text or embedding model changes the hash.
 */
export const computeNoteContentHash = (note, model = EMBEDDING_MODEL) => {
  const payload = JSON.stringify({
    model,
    title: String(note?.title ?? '').trim(),
    content: String(note?.content ?? '').trim(),
    tags: normalizeNoteTags(note?.tags),
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
};

const formatChunkHeader = (title, tags) => {
  const cleanTitle = String(title ?? '').trim() || 'Untitled Note';
  const cleanTags = normalizeNoteTags(tags);
  return cleanTags.length > 0
    ? `Title: ${cleanTitle}\nTags: ${cleanTags.join(', ')}`
    : `Title: ${cleanTitle}`;
};

/**
 * Parses Markdown into block units preserving fenced code blocks intact
 * and attaching heading lines to the paragraph/block that follows them.
 */
const parseMarkdownUnits = (rawContent) => {
  const lines = String(rawContent ?? '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let inCodeFence = false;
  let fenceMarker = '';
  let buffer = [];

  const flushBuffer = () => {
    const text = buffer.join('\n').trim();
    buffer = [];
    if (text) blocks.push(text);
  };

  for (const line of lines) {
    const fenceMatch = line.match(/^\s*(```+|~~~+)/);
    if (fenceMatch) {
      const marker = fenceMatch[1][0];
      if (!inCodeFence) {
        inCodeFence = true;
        fenceMarker = marker;
        buffer.push(line);
        continue;
      }
      if (marker === fenceMarker) {
        buffer.push(line);
        flushBuffer();
        inCodeFence = false;
        fenceMarker = '';
        continue;
      }
    }

    if (inCodeFence) {
      buffer.push(line);
      continue;
    }

    // Start a new block on Markdown headings so headings stay grouped with their section
    if (/^#{1,6}\s+/.test(line)) {
      flushBuffer();
      buffer.push(line);
      continue;
    }

    // Blank line splits paragraphs
    if (!line.trim()) {
      flushBuffer();
      continue;
    }

    buffer.push(line);
  }
  flushBuffer();

  // Merge standalone heading blocks with the immediately following block
  const units = [];
  for (let i = 0; i < blocks.length; i += 1) {
    const current = blocks[i];
    const isStandaloneHeading = /^#{1,6}\s+[^\n]+$/.test(current);
    if (isStandaloneHeading && i + 1 < blocks.length) {
      units.push(`${current}\n\n${blocks[i + 1]}`);
      i += 1;
    } else {
      units.push(current);
    }
  }

  return units;
};

/**
 * Splits a single oversized block (exceeding maxChars) into smaller slices
 * along line boundaries, then sentence boundaries, then hard word slices.
 */
const splitOversizedUnit = (unit, maxChars) => {
  if (unit.length <= maxChars) return [unit];

  const lines = unit.split('\n');
  const pieces = [];
  let current = '';

  const pushCurrent = () => {
    const trimmed = current.trim();
    if (trimmed) pieces.push(trimmed);
    current = '';
  };

  for (const line of lines) {
    if (line.length > maxChars) {
      pushCurrent();
      const sentences = line.split(/(?<=[.!?])\s+/);
      let sBuf = '';
      for (const sentence of sentences) {
        if (sentence.length > maxChars) {
          if (sBuf.trim()) {
            pieces.push(sBuf.trim());
            sBuf = '';
          }
          // Hard word-aware split as final fallback
          let rest = sentence.trim();
          while (rest.length > maxChars) {
            let cut = rest.lastIndexOf(' ', maxChars);
            if (cut < Math.floor(maxChars * 0.5)) cut = maxChars;
            pieces.push(rest.slice(0, cut).trim());
            rest = rest.slice(cut).trim();
          }
          if (rest) pieces.push(rest);
        } else if (!sBuf) {
          sBuf = sentence;
        } else if (sBuf.length + 1 + sentence.length <= maxChars) {
          sBuf = `${sBuf} ${sentence}`;
        } else {
          pieces.push(sBuf.trim());
          sBuf = sentence;
        }
      }
      if (sBuf.trim()) pieces.push(sBuf.trim());
      continue;
    }

    if (!current) {
      current = line;
    } else if (current.length + 1 + line.length <= maxChars) {
      current = `${current}\n${line}`;
    } else {
      pushCurrent();
      current = line;
    }
  }
  pushCurrent();

  return pieces;
};

/**
 * Chunks a note by headings and paragraphs targeting ~300-500 tokens each,
 * prepending Title and Tags into every chunk so retrieval always carries context.
 */
export const chunkNote = (
  note,
  { minTokens = TARGET_MIN_TOKENS, maxTokens = TARGET_MAX_TOKENS } = {}
) => {
  const title = String(note?.title ?? '').trim();
  const content = String(note?.content ?? '').trim();
  const tags = normalizeNoteTags(note?.tags);

  if (!title && !content) return [];

  const header = formatChunkHeader(title, tags);
  const maxTotalChars = maxTokens * CHARS_PER_TOKEN;
  const minTotalChars = minTokens * CHARS_PER_TOKEN;
  const headerOverhead = header.length + 2; // "\n\n"
  // Ensure body budget stays sensible even if a note has a very long title
  const maxBodyChars = Math.max(400, maxTotalChars - headerOverhead);
  const minBodyChars = Math.max(200, minTotalChars - headerOverhead);

  if (!content) {
    return [{ chunkIndex: 0, text: header, tokens: estimateTokens(header) }];
  }

  const rawUnits = parseMarkdownUnits(content);
  const units = rawUnits.flatMap((unit) => splitOversizedUnit(unit, maxBodyChars));

  const rawBodies = [];
  let buf = '';

  for (const unit of units) {
    if (!buf) {
      buf = unit;
      continue;
    }

    const combinedLen = buf.length + 2 + unit.length;
    const isNextHeading = /^#{1,6}\s+/.test(unit);

    // Flush before a new heading once we've met the ~300-token target,
    // or anytime adding the next block would exceed the ~500-token ceiling.
    if (combinedLen > maxBodyChars || (isNextHeading && buf.length >= minBodyChars)) {
      rawBodies.push(buf.trim());
      buf = unit;
    } else {
      buf = `${buf}\n\n${unit}`;
    }
  }
  if (buf.trim()) {
    rawBodies.push(buf.trim());
  }

  // Merge a tiny trailing chunk into the previous chunk if it still fits within maxBodyChars
  if (rawBodies.length > 1) {
    const last = rawBodies[rawBodies.length - 1];
    const prev = rawBodies[rawBodies.length - 2];
    if (last.length < Math.floor(minBodyChars * 0.4) && prev.length + 2 + last.length <= maxBodyChars) {
      rawBodies[rawBodies.length - 2] = `${prev}\n\n${last}`;
      rawBodies.pop();
    }
  }

  return rawBodies.map((body, chunkIndex) => {
    const text = `${header}\n\n${body}`;
    return {
      chunkIndex,
      text,
      tokens: estimateTokens(text),
    };
  });
};

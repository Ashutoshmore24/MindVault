export const MAX_TAGS_PER_NOTE = 5;
export const MAX_TAG_LENGTH = 20;

const parseRawTagsInput = (rawValue) => {
  if (rawValue === undefined) {
    return { provided: false, value: [] };
  }
  if (rawValue === null || rawValue === '') {
    return { provided: true, value: [] };
  }
  if (Array.isArray(rawValue)) {
    return { provided: true, value: rawValue };
  }
  if (typeof rawValue === 'string') {
    const trimmed = rawValue.trim();
    if (!trimmed) {
      return { provided: true, value: [] };
    }
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return { provided: true, value: parsed };
      }
      return { provided: true, error: 'Tags must be an array of strings.' };
    } catch {
      return { provided: true, error: 'Tags must be an array of strings.' };
    }
  }
  return { provided: true, error: 'Tags must be an array of strings.' };
};

/**
 * Validates and normalizes note tags:
 * - max 5 tags per note
 * - max 20 characters per tag
 * - trimmed and lowercased
 * - no duplicates (case-insensitive)
 */
export const validateTags = (rawValue) => {
  const parsed = parseRawTagsInput(rawValue);
  if (!parsed.provided) {
    return { valid: true, provided: false, tags: [] };
  }
  if (parsed.error) {
    return { valid: false, provided: true, error: parsed.error };
  }

  const input = parsed.value;
  if (input.length > MAX_TAGS_PER_NOTE) {
    return {
      valid: false,
      provided: true,
      error: `You can add up to ${MAX_TAGS_PER_NOTE} tags per note.`,
    };
  }

  const seen = new Set();
  const normalized = [];

  for (const item of input) {
    if (typeof item !== 'string') {
      return { valid: false, provided: true, error: 'Each tag must be a string.' };
    }
    const tag = item.trim().toLowerCase();
    if (!tag) {
      return { valid: false, provided: true, error: 'Tags cannot be empty.' };
    }
    if (tag.length > MAX_TAG_LENGTH) {
      return {
        valid: false,
        provided: true,
        error: `Each tag must be ${MAX_TAG_LENGTH} characters or fewer.`,
      };
    }
    if (seen.has(tag)) {
      return {
        valid: false,
        provided: true,
        error: `Duplicate tag "${tag}" is not allowed.`,
      };
    }
    seen.add(tag);
    normalized.push(tag);
  }

  return { valid: true, provided: true, tags: normalized };
};

export const normalizeTagFilter = (rawTag) => {
  if (typeof rawTag !== 'string') return '';
  const tag = rawTag.trim().toLowerCase();
  if (!tag || tag.length > MAX_TAG_LENGTH) return '';
  return tag;
};

export const areTagListsEqual = (a = [], b = []) => {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i] !== b[i]) return false;
  }
  return true;
};

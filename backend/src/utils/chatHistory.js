export const DEFAULT_HISTORY_TOKEN_BUDGET = 2000;
const CHARS_PER_TOKEN = 4;
const MESSAGE_OVERHEAD_TOKENS = 4;

export const getHistoryTokenBudget = () => {
  const raw = process.env.RAG_HISTORY_TOKEN_BUDGET;
  if (raw === undefined || raw === null || String(raw).trim() === '') {
    return DEFAULT_HISTORY_TOKEN_BUDGET;
  }
  const parsed = Number.parseInt(String(raw).trim(), 10);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return DEFAULT_HISTORY_TOKEN_BUDGET;
  }
  return parsed;
};

export const estimateMessageTokens = (text = '') =>
  Math.ceil(String(text || '').length / CHARS_PER_TOKEN) + MESSAGE_OVERHEAD_TOKENS;

/**
 * Validates untrusted browser-supplied chat history and keeps only the newest
 * contiguous complete (user -> assistant) exchanges that fit within `maxTokens`.
 * Oldest exchanges are dropped first. Incomplete/malformed entries are ignored.
 * Never persists history anywhere.
 */
export const trimConversationHistory = (
  rawHistory,
  maxTokens = getHistoryTokenBudget()
) => {
  if (!Array.isArray(rawHistory) || !Number.isFinite(maxTokens) || maxTokens <= 0) {
    return [];
  }

  const sanitized = [];
  for (const item of rawHistory) {
    if (!item || typeof item !== 'object') continue;
    const role = item.role;
    if (role !== 'user' && role !== 'assistant') continue;
    if (typeof item.text !== 'string') continue;
    const text = item.text.trim();
    if (!text) continue;
    sanitized.push({ role, text });
  }

  // Group into complete (user, assistant) exchanges in order
  const exchanges = [];
  let pendingUser = null;
  for (const msg of sanitized) {
    if (msg.role === 'user') {
      pendingUser = msg;
      continue;
    }
    if (msg.role === 'assistant' && pendingUser) {
      const tokens =
        estimateMessageTokens(pendingUser.text) +
        estimateMessageTokens(msg.text);
      exchanges.push({
        user: pendingUser,
        assistant: msg,
        tokens,
      });
      pendingUser = null;
    }
  }

  // Keep newest contiguous complete exchanges that fit within the token budget
  const kept = [];
  let usedTokens = 0;
  for (let i = exchanges.length - 1; i >= 0; i -= 1) {
    const ex = exchanges[i];
    if (usedTokens + ex.tokens > maxTokens) {
      break;
    }
    usedTokens += ex.tokens;
    kept.push(ex);
  }

  kept.reverse();
  const result = [];
  for (const ex of kept) {
    result.push(ex.user, ex.assistant);
  }
  return result;
};

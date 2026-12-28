const DRAFT_PREFIX = "mindvault-draft:";

const normalizeTags = (tags) =>
  Array.isArray(tags)
    ? tags.filter((tag) => typeof tag === "string").map((tag) => tag.trim().toLowerCase())
    : [];

export const getDraftKey = (userId, noteId = null) => {
  if (!userId) return null;
  const safeUser = String(userId);
  return noteId
    ? `${DRAFT_PREFIX}${safeUser}:note:${String(noteId)}`
    : `${DRAFT_PREFIX}${safeUser}:create`;
};

export const readDraft = (key) => {
  if (!key || typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return {
      title: typeof parsed.title === "string" ? parsed.title : "",
      content: typeof parsed.content === "string" ? parsed.content : "",
      tags: normalizeTags(parsed.tags),
      updatedAt: typeof parsed.updatedAt === "number" ? parsed.updatedAt : Date.now(),
    };
  } catch {
    return null;
  }
};

export const saveDraft = (key, { title = "", content = "", tags = [] }) => {
  if (!key || typeof window === "undefined") return false;
  try {
    const payload = {
      title: String(title ?? ""),
      content: String(content ?? ""),
      tags: normalizeTags(tags),
      updatedAt: Date.now(),
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
};

export const clearDraft = (key) => {
  if (!key || typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(key);
  } catch {
    // Ignore storage access errors
  }
};

export const clearUserDrafts = (userId) => {
  if (typeof window === "undefined") return;
  try {
    const prefix = userId ? `${DRAFT_PREFIX}${String(userId)}:` : DRAFT_PREFIX;
    const keysToRemove = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const k = window.localStorage.key(i);
      if (k && k.startsWith(prefix)) {
        keysToRemove.push(k);
      }
    }
    keysToRemove.forEach((k) => window.localStorage.removeItem(k));
  } catch {
    // Ignore storage access errors
  }
};

export const areTagsEqual = (a, b) => {
  const listA = normalizeTags(a);
  const listB = normalizeTags(b);
  if (listA.length !== listB.length) return false;
  return listA.every((tag, idx) => tag === listB[idx]);
};

export const hasDraftChanges = (draft, baseline) => {
  if (!draft) return false;
  const baseTitle = String(baseline?.title ?? "");
  const baseContent = String(baseline?.content ?? "");
  return (
    String(draft.title ?? "") !== baseTitle ||
    String(draft.content ?? "") !== baseContent ||
    !areTagsEqual(draft.tags, baseline?.tags)
  );
};

export const formatDraftTime = (timestamp) => {
  if (!timestamp) return "earlier";
  try {
    return new Date(timestamp).toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  } catch {
    return "earlier";
  }
};

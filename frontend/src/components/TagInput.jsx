import { useState } from "react";
import { PlusIcon, TagIcon, XIcon } from "lucide-react";
import toast from "react-hot-toast";

export const MAX_TAGS = 5;
export const MAX_TAG_LENGTH = 20;

export default function TagInput({
  tags = [],
  onChange,
  disabled = false,
  readOnly = false,
}) {
  const [draft, setDraft] = useState("");
  const currentTags = Array.isArray(tags) ? tags : [];
  const atLimit = currentTags.length >= MAX_TAGS;

  const commitTag = (rawValue) => {
    const cleaned = String(rawValue ?? "").trim().toLowerCase();
    if (!cleaned) return false;
    if (currentTags.length >= MAX_TAGS) {
      toast.error(`You can add up to ${MAX_TAGS} tags per note.`);
      return false;
    }
    if (cleaned.length > MAX_TAG_LENGTH) {
      toast.error(`Each tag must be ${MAX_TAG_LENGTH} characters or fewer.`);
      return false;
    }
    if (currentTags.includes(cleaned)) {
      toast.error(`Tag "${cleaned}" is already added.`);
      return false;
    }

    onChange([...currentTags, cleaned]);
    setDraft("");
    return true;
  };

  const handleRemove = (tagToRemove) => {
    if (disabled || readOnly) return;
    onChange(currentTags.filter((tag) => tag !== tagToRemove));
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      commitTag(draft);
      return;
    }
    if (e.key === "Backspace" && !draft && currentTags.length > 0) {
      onChange(currentTags.slice(0, -1));
    }
  };

  if (readOnly) {
    if (currentTags.length === 0) return null;
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        {currentTags.map((tag) => (
          <span
            key={tag}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium border rounded-full bg-emerald-500/10 text-emerald-500 border-emerald-500/20"
          >
            <TagIcon className="w-3 h-3" />
            <span>{tag}</span>
          </span>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="note-tags-input" className="py-0 label">
          <span className="inline-flex items-center gap-1.5 label-text">
            <TagIcon className="w-3.5 h-3.5 text-emerald-500" />
            Tags ({currentTags.length}/{MAX_TAGS})
          </span>
        </label>
        <span className="text-xs text-base-content/50">
          Lowercase, max {MAX_TAG_LENGTH} chars, press Enter or comma
        </span>
      </div>

      {currentTags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {currentTags.map((tag) => (
            <span
              key={tag}
              className="inline-flex items-center gap-1 pl-2.5 pr-1.5 py-1 text-xs font-medium border rounded-full bg-emerald-500/10 text-emerald-500 border-emerald-500/25"
            >
              <span>#{tag}</span>
              <button
                type="button"
                onClick={() => handleRemove(tag)}
                disabled={disabled}
                aria-label={`Remove tag ${tag}`}
                className="flex items-center justify-center w-4 h-4 transition-colors rounded-full hover:bg-emerald-500/25 disabled:opacity-50"
              >
                <XIcon className="w-3 h-3" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex items-center gap-2">
        <input
          id="note-tags-input"
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={handleKeyDown}
          disabled={disabled || atLimit}
          maxLength={MAX_TAG_LENGTH}
          placeholder={
            atLimit
              ? `Maximum ${MAX_TAGS} tags reached`
              : "Add a tag (e.g. work, ideas)"
          }
          className="flex-1 h-9 text-sm input input-bordered disabled:opacity-60"
        />
        <button
          type="button"
          onClick={() => commitTag(draft)}
          disabled={disabled || atLimit || !draft.trim()}
          className="gap-1 h-9 min-h-9 btn btn-outline btn-sm border-base-content/15 hover:border-emerald-500/40 hover:bg-emerald-500/10 hover:text-emerald-500 disabled:opacity-45"
        >
          <PlusIcon className="w-3.5 h-3.5" />
          <span>Add</span>
        </button>
      </div>
    </div>
  );
}

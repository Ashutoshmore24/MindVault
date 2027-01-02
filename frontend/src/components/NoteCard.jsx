import { ArchiveIcon, CalendarIcon, ImageIcon, PinIcon, SparklesIcon, Trash2Icon } from "lucide-react";
import toast from "react-hot-toast";
import { formatDate, stripMarkdown } from "../lib/utils";
import { Link, useNavigate } from "react-router-dom";
import api from "../lib/axios.js";

const NoteCard = ({
  note,
  setNotes,
  onTogglePin,
  onArchiveNote,
  onDeleteNote,
  onTagClick,
  activeTag = "",
}) => {
  const navigate = useNavigate();

  const handleTogglePin = async (e) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      const res = await api.patch(`/api/notes/${note._id}/pin`);
      const updated = res.data?.note;
      if (updated) {
        if (onTogglePin) {
          onTogglePin(updated);
        } else {
          setNotes((prev) =>
            prev.map((item) => (item._id === updated._id ? updated : item))
          );
        }
        toast.success(updated.isPinned ? "Note pinned" : "Note unpinned");
      }
    } catch (error) {
      console.error("Error toggling pin", error);
      toast.error("Failed to update pin status");
    }
  };

  const handleArchive = async (e, id) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      await api.patch(`/api/notes/${id}/archive`, { isArchived: true });
      if (onArchiveNote) {
        onArchiveNote(id, Boolean(note.isPinned));
      } else {
        setNotes((prev) => prev.filter((item) => item._id !== id));
      }
      toast.success("Note archived");
    } catch (error) {
      console.error("Error archiving note", error);
      toast.error("Failed to archive note");
    }
  };

  const handleMoveToTrash = async (e, id) => {
    e.preventDefault();
    e.stopPropagation();

    try {
      await api.delete(`/api/notes/${id}`);
      if (onDeleteNote) {
        onDeleteNote(id, Boolean(note.isPinned));
      } else {
        setNotes((prev) => prev.filter((item) => item._id !== id));
      }
      toast.success("Moved to Recycle Bin");
    } catch (error) {
      console.error("Error moving note to Recycle Bin", error);
      toast.error("Failed to move note to Recycle Bin");
    }
  };

  const coverUrl = note.attachments?.[0]?.url || note.coverUrl || "";
  const attachmentCount = note.attachments?.length || note.attachmentCount || 0;
  const hasAiSummary = Boolean(note.summary || note.hasSummary);
  const noteTags = Array.isArray(note.tags) ? note.tags : [];
  const plainSnippet = stripMarkdown(note.content);

  const handleTagClick = (e, tag) => {
    e.preventDefault();
    e.stopPropagation();
    if (onTagClick) {
      onTagClick(tag);
    } else {
      navigate(`/?tag=${encodeURIComponent(tag)}`);
    }
  };

  return (
    <Link
      to={`/notes/${note._id}`}
      className={`group flex flex-col overflow-hidden rounded-2xl border shadow-sm hover:shadow-xl mv-vault-surface mv-card-hover ${
        note.isPinned
          ? "!border-amber-500/45 ring-1 ring-amber-500/20"
          : "hover:!border-base-content/30"
      }`}
    >
      {coverUrl && (
        <div className="relative w-full overflow-hidden h-48 sm:h-52 bg-base-200">
          <img
            src={coverUrl}
            alt={note.title}
            loading="lazy"
            className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
          />
          {attachmentCount > 1 && (
            <span className="absolute inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-white rounded-full bg-black/70 backdrop-blur-sm bottom-2.5 right-2.5">
              <ImageIcon className="w-3 h-3" />
              {attachmentCount}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col flex-1 min-w-0 p-4 sm:p-5">
        {/* Title + Pin */}
        <div className="flex items-start justify-between gap-2.5">
          <h3 className="text-[17px] font-bold leading-snug tracking-tight transition-colors break-words text-base-content group-hover:text-violet-500">
            {note.title}
          </h3>
          <button
            type="button"
            onClick={handleTogglePin}
            aria-label={note.isPinned ? "Unpin note" : "Pin note"}
            title={note.isPinned ? "Unpin note" : "Pin note"}
            className={`flex-shrink-0 flex items-center justify-center w-7 h-7 -mt-0.5 -mr-1 rounded-lg mv-btn-press ${
              note.isPinned
                ? "text-amber-400 bg-amber-500/15"
                : "text-base-content/45 hover:text-amber-400 hover:bg-amber-500/10"
            }`}
          >
            <PinIcon className={`w-4 h-4 ${note.isPinned ? "fill-current" : ""}`} />
          </button>
        </div>

        {/* Content snippet */}
        <p className="mt-2.5 text-[13.5px] leading-relaxed break-words text-base-content/65 line-clamp-4">
          {plainSnippet}
        </p>

        {/* Tags + optional AI summary badge */}
        {(noteTags.length > 0 || hasAiSummary) && (
          <div className="flex flex-wrap items-center gap-1.5 mt-4">
            {noteTags.map((tag) => {
              const isSelected = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => handleTagClick(e, tag)}
                  aria-label={`Filter notes by tag ${tag}`}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center px-2.5 py-0.5 text-[11px] font-medium rounded-full border transition-colors mv-btn-press ${
                    isSelected
                      ? "bg-violet-500 text-white border-violet-500"
                      : "mv-vault-pill hover:!border-violet-400/50 hover:text-violet-400"
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
            {hasAiSummary && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/25">
                <SparklesIcon className="flex-shrink-0 w-3 h-3" />
                <span>AI summary</span>
              </span>
            )}
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between gap-2 pt-4 mt-auto">
          <span className="inline-flex items-center gap-1.5 text-xs font-medium text-base-content/50">
            <CalendarIcon className="w-3.5 h-3.5 opacity-80" />
            {formatDate(new Date(note.createdAt))}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              className={`flex items-center justify-center rounded-lg w-7 h-7 mv-btn-press ${
                note.isPinned
                  ? "text-amber-400 bg-amber-500/15"
                  : "text-base-content/45 hover:text-amber-400 hover:bg-amber-500/10"
              }`}
              onClick={handleTogglePin}
              title={note.isPinned ? "Unpin note" : "Pin note"}
              aria-label={note.isPinned ? "Unpin note" : "Pin note"}
            >
              <PinIcon className={`w-3.5 h-3.5 ${note.isPinned ? "fill-current" : ""}`} />
            </button>

            <button
              type="button"
              className="flex items-center justify-center rounded-lg w-7 h-7 text-base-content/45 hover:text-indigo-400 hover:bg-indigo-500/10 mv-btn-press"
              onClick={(e) => handleArchive(e, note._id)}
              title="Archive note"
              aria-label="Archive note"
            >
              <ArchiveIcon className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              className="flex items-center justify-center rounded-lg w-7 h-7 text-base-content/45 hover:text-error hover:bg-error/10 mv-btn-press"
              onClick={(e) => handleMoveToTrash(e, note._id)}
              title="Move to Recycle Bin"
              aria-label="Move to Recycle Bin"
            >
              <Trash2Icon className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </Link>
  );
};

export default NoteCard;

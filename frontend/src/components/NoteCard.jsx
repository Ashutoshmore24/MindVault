import { ArchiveIcon, ImageIcon, PinIcon, SparklesIcon, Trash2Icon } from "lucide-react";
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
      className={`group flex flex-col overflow-hidden rounded-2xl bg-base-100/80 backdrop-blur-md border shadow-sm hover:shadow-xl mv-card-hover ${
        note.isPinned
          ? "border-amber-500/40 ring-1 ring-amber-500/15"
          : "border-base-content/10 hover:border-emerald-500/35"
      }`}
    >
      {coverUrl && (
        <div className="relative w-full overflow-hidden h-36 bg-base-200">
          <img
            src={coverUrl}
            alt={note.title}
            loading="lazy"
            className="object-cover w-full h-full transition-transform duration-300 group-hover:scale-105"
          />
          {attachmentCount > 1 && (
            <span className="absolute inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium text-white rounded-full bg-black/70 backdrop-blur-sm bottom-2 right-2">
              <ImageIcon className="w-3 h-3" />
              {attachmentCount}
            </span>
          )}
        </div>
      )}

      <div className="flex flex-col flex-1 min-w-0 p-4 sm:p-5">
        {/* Title + Pin */}
        <div className="flex items-start justify-between gap-2">
          <h3 className="text-base font-semibold leading-snug tracking-tight transition-colors break-words sm:text-[17px] text-base-content group-hover:text-emerald-500">
            {note.title}
          </h3>
          <button
            type="button"
            onClick={handleTogglePin}
            aria-label={note.isPinned ? "Unpin note" : "Pin note"}
            title={note.isPinned ? "Unpin note" : "Pin note"}
            className={`flex-shrink-0 flex items-center justify-center w-7 h-7 rounded-lg mv-btn-press ${
              note.isPinned
                ? "text-amber-500 bg-amber-500/10"
                : "text-base-content/40 hover:text-amber-500 hover:bg-amber-500/10"
            }`}
          >
            <PinIcon className={`w-3.5 h-3.5 ${note.isPinned ? "fill-current" : ""}`} />
          </button>
        </div>

        {/* Content */}
        <p className="mt-2 text-sm leading-relaxed break-words text-base-content/65 line-clamp-3">
          {stripMarkdown(note.content)}
        </p>

        {noteTags.length > 0 && (
          <div className="flex flex-wrap gap-1.5 mt-3">
            {noteTags.map((tag) => {
              const isSelected = activeTag === tag;
              return (
                <button
                  key={tag}
                  type="button"
                  onClick={(e) => handleTagClick(e, tag)}
                  aria-label={`Filter notes by tag ${tag}`}
                  aria-pressed={isSelected}
                  className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-full border transition-colors mv-btn-press ${
                    isSelected
                      ? "bg-emerald-500 text-slate-950 border-emerald-500"
                      : "bg-base-200/70 text-base-content/75 border-base-content/10 hover:border-emerald-500/40 hover:text-emerald-500"
                  }`}
                >
                  #{tag}
                </button>
              );
            })}
          </div>
        )}

        {hasAiSummary && (
          <div className="inline-flex items-center gap-1.5 w-fit px-2 py-0.5 mt-3 text-[11px] font-medium rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
            <SparklesIcon className="flex-shrink-0 w-3 h-3" />
            <span>AI summary</span>
          </div>
        )}

        {/* Footer */}
        <div className="flex items-center justify-between pt-3 mt-auto border-t border-base-content/10">
          <span className="text-[11px] font-medium tracking-wide uppercase text-base-content/45">
            {formatDate(new Date(note.createdAt))}
          </span>

          <div className="flex items-center gap-0.5">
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

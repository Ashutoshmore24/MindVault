import { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../lib/axios.js";
import toast from "react-hot-toast";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  ChevronDownIcon,
  DownloadIcon,
  FileTextIcon,
  ImagePlusIcon,
  Loader2Icon,
  PinIcon,
  PrinterIcon,
  RotateCcwIcon,
  SaveIcon,
  SparklesIcon,
  Trash2Icon,
  Undo2Icon,
  WandSparklesIcon,
  XIcon,
} from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import NotFoundPage from "../components/NotFoundPage.jsx";
import RichMarkdownEditor from "../components/RichMarkdownEditor.jsx";
import TagInput from "../components/TagInput.jsx";
import { formatDate } from "../lib/utils.js";
import {
  clearDraft,
  formatDraftTime,
  getDraftKey,
  hasDraftChanges,
  readDraft,
  saveDraft,
} from "../lib/drafts.js";
import { downloadNoteAsMarkdown, toSafeFilename } from "../lib/noteExport.js";
import { useDocumentSeo } from "../lib/seo.js";

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export default function NoteDetail({ user }) {
  useDocumentSeo({
    title: "Note — MindVault",
    description: "View or edit your private MindVault note.",
    robots: "noindex, nofollow",
  });
  const [note, setNote] = useState(null);
  const [savedNote, setSavedNote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [summarizing, setSummarizing] = useState(false);
  const [fixingGrammar, setFixingGrammar] = useState(false);
  const [suggestingTitle, setSuggestingTitle] = useState(false);
  const [previousDraft, setPreviousDraft] = useState(null);
  const [togglingPin, setTogglingPin] = useState(false);
  const [togglingArchive, setTogglingArchive] = useState(false);
  const [newImages, setNewImages] = useState([]);
  const [removePublicIds, setRemovePublicIds] = useState([]);
  const [pendingDraft, setPendingDraft] = useState(null);
  const [draftChecked, setDraftChecked] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState(null);
  const [downloadMenuOpen, setDownloadMenuOpen] = useState(false);

  const fileInputRef = useRef(null);
  const downloadMenuRef = useRef(null);
  const newImagesRef = useRef([]);
  const navigate = useNavigate();
  const { id } = useParams();
  const userId = user?.id || user?._id || null;
  const draftKey = getDraftKey(userId, id);

  useEffect(() => {
    newImagesRef.current = newImages;
  }, [newImages]);

  useEffect(() => {
    return () => {
      newImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  useEffect(() => {
    const fetchNote = async () => {
      try {
        const res = await api.get(`/api/notes/${id}`);
        const fetched = res.data.existingNote;
        setNote(fetched);
        setSavedNote(fetched);
        if (draftKey && !fetched?.isDeleted) {
          const existing = readDraft(draftKey);
          if (existing && hasDraftChanges(existing, fetched)) {
            setPendingDraft(existing);
          }
        }
        setDraftChecked(true);
      } catch (error) {
        console.error("Error fetching note", error);
        toast.error("Failed to fetch the note");
      } finally {
        setLoading(false);
      }
    };

    fetchNote();
  }, [id, draftKey]);

  const isTrashed = Boolean(note?.isDeleted);
  const isArchived = Boolean(note?.isArchived) && !isTrashed;
  const hasUnsavedEdits = Boolean(
    savedNote &&
      note &&
      (hasDraftChanges(note, savedNote) || newImages.length > 0 || removePublicIds.length > 0)
  );

  // Debounced autosave of unsaved text/tag edits to localStorage
  useEffect(() => {
    if (!draftChecked || !draftKey || !savedNote || !note || isTrashed || pendingDraft || saving) {
      return undefined;
    }
    const dirty = hasDraftChanges(note, savedNote);
    const timer = window.setTimeout(() => {
      if (!dirty) {
        clearDraft(draftKey);
        setDraftSavedAt(null);
      } else if (
        saveDraft(draftKey, {
          title: note.title || "",
          content: note.content || "",
          tags: note.tags || [],
        })
      ) {
        setDraftSavedAt(Date.now());
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draftChecked, draftKey, savedNote, note, isTrashed, pendingDraft, saving]);

  // Close Download dropdown on outside click or Escape
  useEffect(() => {
    if (!downloadMenuOpen) return undefined;
    const onPointerDown = (e) => {
      if (downloadMenuRef.current && !downloadMenuRef.current.contains(e.target)) {
        setDownloadMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") setDownloadMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [downloadMenuOpen]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    setNote((prev) => ({
      ...prev,
      title: pendingDraft.title,
      content: pendingDraft.content,
      tags: pendingDraft.tags,
    }));
    setPendingDraft(null);
    toast.success("Draft restored.");
  };

  const handleDiscardDraft = () => {
    clearDraft(draftKey);
    setPendingDraft(null);
    setDraftSavedAt(null);
    toast.success("Draft discarded.");
  };

  const handleDownloadMarkdown = () => {
    setDownloadMenuOpen(false);
    if (!savedNote) return;
    const filename = downloadNoteAsMarkdown(savedNote);
    if (hasUnsavedEdits) {
      toast.success(`Downloaded last saved version (${filename}). Save to include edits.`);
    } else {
      toast.success(`Downloaded ${filename}`);
    }
  };

  const handlePrintPdf = () => {
    setDownloadMenuOpen(false);
    if (!savedNote) return;
    const originalTitle = document.title;
    const safeTitle = toSafeFilename(savedNote.title);
    document.title = safeTitle;

    const restoreTitle = () => {
      document.title = originalTitle;
      window.removeEventListener("afterprint", restoreTitle);
    };
    window.addEventListener("afterprint", restoreTitle);

    if (hasUnsavedEdits) {
      toast("Printing last saved version. Save to include edits.", { icon: "ℹ️" });
    }

    window.requestAnimationFrame(() => {
      window.setTimeout(() => {
        window.print();
      }, 60);
    });
  };

  const keptAttachments = (note?.attachments || []).filter(
    (att) => !removePublicIds.includes(att.publicId)
  );
  const totalAttachments = keptAttachments.length + newImages.length;

  const handleImageSelect = (e) => {
    const incoming = Array.from(e.target.files || []);
    e.target.value = "";
    if (!incoming.length) return;

    const remainingSlots = MAX_IMAGES - totalAttachments;
    if (remainingSlots <= 0) {
      toast.error(`You can attach up to ${MAX_IMAGES} images per note.`);
      return;
    }

    const valid = [];
    let runningTotalBytes = newImages.reduce((sum, item) => sum + (item.file?.size || 0), 0);
    for (const file of incoming) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        toast.error(`Skipped "${file.name}": only JPEG, PNG, WebP, or GIF allowed.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`Skipped "${file.name}": must be 5 MB or smaller.`);
        continue;
      }
      if (runningTotalBytes + file.size > MAX_TOTAL_IMAGE_BYTES) {
        toast.error(`Skipped "${file.name}": total new uploads cannot exceed 15 MB.`);
        continue;
      }
      if (valid.length >= remainingSlots) {
        toast.error(`Only ${MAX_IMAGES} images can be attached per note.`);
        break;
      }
      runningTotalBytes += file.size;
      valid.push({
        id: `${file.name}-${file.lastModified}-${Math.random().toString(36).slice(2)}`,
        file,
        previewUrl: URL.createObjectURL(file),
      });
    }

    if (valid.length > 0) {
      setNewImages((prev) => [...prev, ...valid]);
    }
  };

  const handleRemoveExisting = (publicId) => {
    setRemovePublicIds((prev) => (prev.includes(publicId) ? prev : [...prev, publicId]));
  };

  const handleRemoveNew = (tempId) => {
    setNewImages((prev) => {
      const target = prev.find((item) => item.id === tempId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== tempId);
    });
  };

  const handleTogglePin = async () => {
    if (!note || isTrashed || isArchived) return;
    setTogglingPin(true);
    try {
      const res = await api.patch(`/api/notes/${id}/pin`);
      const updated = res.data?.note;
      if (updated) {
        setNote((prev) => ({ ...prev, isPinned: updated.isPinned }));
        setSavedNote((prev) => (prev ? { ...prev, isPinned: updated.isPinned } : prev));
        toast.success(updated.isPinned ? "Note pinned" : "Note unpinned");
      }
    } catch {
      toast.error("Failed to update pin status");
    } finally {
      setTogglingPin(false);
    }
  };

  const handleToggleArchive = async () => {
    if (!note || isTrashed) return;
    const nextArchived = !isArchived;
    setTogglingArchive(true);
    try {
      const res = await api.patch(`/api/notes/${id}/archive`, { isArchived: nextArchived });
      const updated = res.data?.note;
      if (updated) {
        setNote((prev) => ({
          ...prev,
          isArchived: updated.isArchived,
          archivedAt: updated.archivedAt,
          isPinned: updated.isPinned,
        }));
        setSavedNote((prev) =>
          prev
            ? {
                ...prev,
                isArchived: updated.isArchived,
                archivedAt: updated.archivedAt,
                isPinned: updated.isPinned,
              }
            : prev
        );
        toast.success(nextArchived ? "Note archived" : "Note unarchived");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update archive status");
    } finally {
      setTogglingArchive(false);
    }
  };

  const handleSummarize = async () => {
    if (!note || isTrashed) return;
    if ((note.content || "").trim().length < 20) {
      toast.error("Write at least 20 characters before summarizing.");
      return;
    }

    setSummarizing(true);
    try {
      const res = await api.post(`/api/notes/${id}/summarize`, {
        title: note.title,
        content: note.content,
      });
      setNote((prev) => ({
        ...prev,
        summary: res.data.summary,
        summaryUpdatedAt: res.data.summaryUpdatedAt,
      }));
      setSavedNote((prev) =>
        prev
          ? {
              ...prev,
              summary: res.data.summary,
              summaryUpdatedAt: res.data.summaryUpdatedAt,
            }
          : prev
      );
      toast.success("Summary generated with Gemini");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to generate summary");
    } finally {
      setSummarizing(false);
    }
  };

  const handleFixGrammar = async () => {
    if (!note || isTrashed) return;
    const currentTitle = note.title || "";
    const currentContent = note.content || "";
    if (!currentTitle.trim() && !currentContent.trim()) {
      toast.error("Write a title or description first.");
      return;
    }

    const original = { title: currentTitle, content: currentContent };
    setFixingGrammar(true);
    try {
      const res = await api.post("/api/notes/fix-grammar", original);
      const nextTitle = typeof res.data?.title === "string" ? res.data.title : currentTitle;
      const nextContent = typeof res.data?.content === "string" ? res.data.content : currentContent;

      if (nextTitle.trim() === currentTitle.trim() && nextContent.trim() === currentContent.trim()) {
        toast.success("Looks great! No grammar changes needed.");
      } else {
        setPreviousDraft(original);
        setNote((prev) => ({ ...prev, title: nextTitle, content: nextContent }));
        toast.success("Grammar fixed for title & description! Click Undo to revert.");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to fix grammar.");
    } finally {
      setFixingGrammar(false);
    }
  };

  const handleUndoGrammar = () => {
    if (!previousDraft) return;
    setNote((prev) => ({
      ...prev,
      title: previousDraft.title,
      content: previousDraft.content,
    }));
    setPreviousDraft(null);
    toast.success("Reverted title & description.");
  };

  const handleSuggestTitle = async () => {
    if (!note || isTrashed) return;
    const currentContent = note.content || "";
    if (!currentContent.trim()) {
      toast.error("Write a description first to suggest a title.");
      return;
    }

    setSuggestingTitle(true);
    try {
      const res = await api.post("/api/notes/suggest-title", { content: currentContent });
      if (res.data?.title) {
        setNote((prev) => ({ ...prev, title: res.data.title }));
        toast.success("Title suggested!");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to suggest a title.");
    } finally {
      setSuggestingTitle(false);
    }
  };

  const aiEditingBusy = fixingGrammar || suggestingTitle;

  const handleDelete = async () => {
    try {
      await api.delete(`/api/notes/${id}`);
      toast.success("Note moved to Recycle Bin");
      navigate("/");
    } catch (error) {
      console.error("Error moving note to Recycle Bin", error);
      toast.error("Failed to move note to Recycle Bin");
    }
  };

  const handleRestore = async () => {
    try {
      const res = await api.post(`/api/notes/${id}/restore`);
      setNote(res.data.note);
      toast.success("Note restored");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to restore note");
    }
  };

  const handlePermanentDelete = async () => {
    if (!window.confirm("Permanently delete this note? This cannot be undone.")) return;
    try {
      await api.delete(`/api/notes/${id}/permanent`);
      toast.success("Note permanently deleted");
      navigate("/trash");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete note");
    }
  };

  const handleSave = async () => {
    if (isTrashed) return;
    if (!note?.title?.trim() || !note?.content?.trim()) {
      toast.error("Title and content cannot be empty");
      return;
    }
    setSaving(true);

    try {
      const nextTags = Array.isArray(note.tags) ? note.tags : [];
      let updatedNote = null;
      if (newImages.length > 0 || removePublicIds.length > 0) {
        const formData = new FormData();
        formData.append("title", note.title);
        formData.append("content", note.content);
        formData.append("tags", JSON.stringify(nextTags));
        if (removePublicIds.length > 0) {
          formData.append("removePublicIds", JSON.stringify(removePublicIds));
        }
        newImages.forEach(({ file }) => formData.append("images", file));
        const res = await api.put(`/api/notes/${id}`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
        updatedNote = res.data?.updatedNote;
      } else {
        const res = await api.put(`/api/notes/${id}`, {
          title: note.title,
          content: note.content,
          tags: nextTags,
        });
        updatedNote = res.data?.updatedNote;
      }
      if (updatedNote) {
        setNote(updatedNote);
        setSavedNote(updatedNote);
      }
      clearDraft(draftKey);
      setDraftSavedAt(null);
      setNewImages([]);
      setRemovePublicIds([]);
      toast.success("Note updated successfully");
      navigate("/");
    } catch (error) {
      console.error("Error updating note", error);
      toast.error(error.response?.data?.message || "Failed to update the note");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[100dvh] gap-3 bg-base-200">
        <Loader2Icon className="w-10 h-10 text-primary animate-spin" />
        <span className="text-sm font-medium text-base-content/70">Loading your note...</span>
      </div>
    );
  }

  if (!note) {
    return <NotFoundPage />;
  }

  return (
    <div className="min-h-[100dvh] antialiased text-base-content">
      {/* Top Navigation Header */}
      <header className="sticky top-0 z-10 border-b backdrop-blur-xl bg-base-100/75 border-base-content/10 mv-no-print">
        <div className="flex items-center justify-between max-w-4xl gap-2 px-3 mx-auto h-14 sm:h-16 sm:px-6">
          <Link
            to={isTrashed ? "/trash" : isArchived ? "/archive" : "/"}
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-btn text-base-content/80 hover:text-primary hover:bg-base-300/50 transition-all duration-200 text-sm font-medium group"
          >
            <ArrowLeftIcon className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">
              {isTrashed
                ? "Back to Recycle Bin"
                : isArchived
                  ? "Back to Archive"
                  : "Back to Notes"}
            </span>
            <span className="inline sm:hidden">Back</span>
          </Link>

          <div className="flex items-center gap-1.5 sm:gap-2">
            {/* Download Dropdown (Markdown / PDF) */}
            <div ref={downloadMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setDownloadMenuOpen((prev) => !prev)}
                aria-haspopup="menu"
                aria-expanded={downloadMenuOpen}
                aria-label="Download note"
                title="Download saved note as Markdown or PDF"
                className="gap-1.5 btn btn-ghost btn-sm text-base-content/80 hover:text-emerald-500 hover:bg-emerald-500/10"
              >
                <DownloadIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Download</span>
                <ChevronDownIcon className="hidden w-3.5 h-3.5 sm:inline" />
              </button>

              {downloadMenuOpen && (
                <div
                  role="menu"
                  aria-label="Download format"
                  className="absolute right-0 z-30 w-56 p-1.5 mt-1.5 border shadow-xl rounded-xl border-base-content/15 bg-base-100 mv-slide-down"
                >
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleDownloadMarkdown}
                    className="flex items-center w-full gap-2.5 px-3 py-2 text-sm text-left transition-colors rounded-lg hover:bg-base-200 text-base-content"
                  >
                    <FileTextIcon className="w-4 h-4 text-emerald-500" />
                    <span>Markdown (.md)</span>
                  </button>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handlePrintPdf}
                    className="flex items-center w-full gap-2.5 px-3 py-2 text-sm text-left transition-colors rounded-lg hover:bg-base-200 text-base-content"
                  >
                    <PrinterIcon className="w-4 h-4 text-sky-500" />
                    <span>PDF (Print view)</span>
                  </button>
                  {hasUnsavedEdits && (
                    <p className="px-3 py-1.5 mt-1 text-[11px] leading-snug border-t text-amber-500 border-base-content/10">
                      Exports the last saved version. Save first to include edits.
                    </p>
                  )}
                </div>
              )}
            </div>

            {!isTrashed ? (
              <>
                {!isArchived && (
                  <button
                    type="button"
                    onClick={handleTogglePin}
                    disabled={togglingPin}
                    aria-label={note.isPinned ? "Unpin note" : "Pin note"}
                    title={note.isPinned ? "Unpin note" : "Pin note"}
                    className={`btn btn-ghost btn-sm btn-circle ${
                      note.isPinned ? "text-warning" : "text-base-content/60"
                    }`}
                  >
                    <PinIcon className={`w-4 h-4 ${note.isPinned ? "fill-current" : ""}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleToggleArchive}
                  disabled={togglingArchive}
                  aria-label={isArchived ? "Unarchive note" : "Archive note"}
                  title={isArchived ? "Unarchive note" : "Archive note"}
                  className="gap-1.5 btn btn-ghost btn-sm text-indigo-400 hover:bg-indigo-500/10"
                >
                  {togglingArchive ? (
                    <Loader2Icon className="w-4 h-4 animate-spin" />
                  ) : isArchived ? (
                    <ArchiveRestoreIcon className="w-4 h-4" />
                  ) : (
                    <ArchiveIcon className="w-4 h-4" />
                  )}
                  <span className="hidden sm:inline">
                    {isArchived ? "Unarchive" : "Archive"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDelete}
                  className="gap-1.5 btn btn-ghost btn-sm text-error hover:bg-error/10"
                  title="Move to Recycle Bin"
                >
                  <Trash2Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">Trash</span>
                </button>

                <button
                  type="button"
                  onClick={handleSave}
                  className="gap-1.5 btn btn-info btn-sm"
                  disabled={saving}
                >
                  {saving ? (
                    <>
                      <Loader2Icon className="w-4 h-4 animate-spin" />
                      <span className="hidden sm:inline">Saving...</span>
                    </>
                  ) : (
                    <>
                      <SaveIcon className="w-4 h-4" />
                      <span>Save</span>
                    </>
                  )}
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleRestore}
                  className="gap-1.5 btn btn-success btn-sm"
                >
                  <RotateCcwIcon className="w-4 h-4" />
                  Restore
                </button>
                <button
                  type="button"
                  onClick={handlePermanentDelete}
                  aria-label="Delete forever"
                  className="gap-1.5 btn btn-error btn-sm btn-outline"
                >
                  <Trash2Icon className="w-4 h-4" />
                  <span className="hidden sm:inline">Delete Forever</span>
                </button>
              </>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-4xl px-2.5 py-4 mx-auto space-y-4 sm:px-6 sm:py-10 sm:space-y-5 mv-no-print">
        {pendingDraft && !isTrashed && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-3 p-3 text-xs border rounded-xl border-amber-500/35 bg-amber-500/10 text-base-content mv-slide-down"
          >
            <span>
              Unsaved draft found from <strong>{formatDraftTime(pendingDraft.updatedAt)}</strong>.
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleRestoreDraft}
                className="h-7 min-h-7 px-3 btn btn-xs bg-emerald-500 hover:bg-emerald-400 text-slate-950 border-none"
              >
                Restore
              </button>
              <button
                type="button"
                onClick={handleDiscardDraft}
                className="h-7 min-h-7 px-3 btn btn-xs btn-ghost text-base-content/80"
              >
                Discard
              </button>
            </div>
          </div>
        )}

        {draftSavedAt && !pendingDraft && !isTrashed && (
          <p className="px-1 text-[11px] text-base-content/50" role="status" aria-live="polite">
            Draft saved locally · {formatDraftTime(draftSavedAt)}
          </p>
        )}
        {isTrashed && (
          <div role="alert" className="alert alert-warning mv-slide-down">
            <span className="text-sm">
              This note is in the Recycle Bin. Restore it to make edits.
            </span>
          </div>
        )}

        {isArchived && (
          <div
            role="status"
            className="flex flex-wrap items-center justify-between gap-2 p-3.5 text-sm border rounded-2xl border-indigo-500/30 bg-indigo-500/10 text-base-content mv-slide-down"
          >
            <span className="flex items-center gap-2">
              <ArchiveIcon className="flex-shrink-0 w-4 h-4 text-indigo-400" />
              This note is archived and hidden from your main vault.
            </span>
            <button
              type="button"
              onClick={handleToggleArchive}
              disabled={togglingArchive}
              className="gap-1.5 btn btn-xs sm:btn-sm border-indigo-500/40 bg-indigo-500/15 hover:bg-indigo-500 text-indigo-500 hover:text-white"
            >
              <ArchiveRestoreIcon className="w-3.5 h-3.5" />
              Unarchive
            </button>
          </div>
        )}

        {/* AI Summary Card */}
        {!isTrashed && (
          <section className="p-4 border shadow-sm sm:p-5 bg-base-100/85 backdrop-blur-md rounded-2xl border-emerald-500/25 mv-scale-in">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <SparklesIcon className="w-4 h-4 text-emerald-500" />
                <h2 className="text-sm font-semibold sm:text-base text-base-content">
                  AI Summary
                </h2>
                {note.summaryUpdatedAt && (
                  <span className="text-xs text-base-content/50">
                    Updated {formatDate(new Date(note.summaryUpdatedAt))}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] leading-snug text-base-content/55">
                  Don&apos;t use AI tools on sensitive or personal information.
                </span>
                <button
                  type="button"
                  onClick={handleSummarize}
                  disabled={summarizing}
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold transition-colors border rounded-xl border-emerald-500/35 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 disabled:opacity-60"
                >
                  {summarizing ? (
                    <>
                      <Loader2Icon className="w-3.5 h-3.5 animate-spin" />
                      Summarizing...
                    </>
                  ) : (
                    <>
                      <SparklesIcon className="w-3.5 h-3.5" />
                      {note.summary ? "Regenerate Summary" : "Summarize Note"}
                    </>
                  )}
                </button>
              </div>
            </div>

            {summarizing && (
              <div className="mt-3 space-y-2 mv-slide-down" role="status" aria-live="polite">
                <div className="relative w-full h-1.5 overflow-hidden rounded-full bg-emerald-500/15">
                  <div className="absolute inset-0 w-full h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 ai-progress-bar" />
                </div>
                <p className="text-xs text-base-content/60">
                  Generating summary with Gemini...
                </p>
              </div>
            )}

            {!summarizing && note.summary ? (
              <p className="mt-3 text-sm leading-relaxed whitespace-pre-line text-base-content/85 mv-fade-in">
                {note.summary}
              </p>
            ) : !summarizing ? (
              <p className="mt-2 text-xs text-base-content/55">
                Generate a concise summary of this note using Gemini.
              </p>
            ) : null}
          </section>
        )}

        <div className="p-3.5 space-y-4 border shadow-sm sm:p-8 sm:space-y-6 bg-base-100/85 backdrop-blur-md rounded-2xl border-base-content/10 md:p-12">
          {/* Common AI Tools for Title & Description */}
          {!isTrashed && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-start gap-2 sm:justify-end sm:gap-1.5">
                <span className="mr-1 text-[11px] leading-snug text-base-content/55">
                  Don&apos;t use AI tools on sensitive or personal information.
                </span>
                <button
                  type="button"
                  onClick={handleSuggestTitle}
                  disabled={aiEditingBusy || !(note.content || "").trim()}
                  title={
                    !(note.content || "").trim()
                      ? "Write a description first to suggest a title"
                      : "Suggest a title based on your description"
                  }
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium transition-colors border rounded-xl border-base-content/15 bg-base-200/60 hover:border-emerald-500/40 hover:text-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  {suggestingTitle ? (
                    <Loader2Icon className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                  ) : (
                    <SparklesIcon className="w-3.5 h-3.5 text-emerald-500" />
                  )}
                  <span>{suggestingTitle ? "Suggesting..." : "Suggest Title"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleFixGrammar}
                  disabled={
                    aiEditingBusy || (!(note.title || "").trim() && !(note.content || "").trim())
                  }
                  title="Fix spelling & grammar in both title and description"
                  className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold transition-colors border rounded-xl border-emerald-500/35 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 disabled:opacity-50"
                >
                  {fixingGrammar ? (
                    <Loader2Icon className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <WandSparklesIcon className="w-3.5 h-3.5" />
                  )}
                  <span>{fixingGrammar ? "Fixing..." : "Fix Grammar"}</span>
                </button>

                {previousDraft && !fixingGrammar && (
                  <button
                    type="button"
                    onClick={handleUndoGrammar}
                    className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium transition-colors rounded-xl text-base-content/70 hover:bg-base-200 hover:text-base-content"
                  >
                    <Undo2Icon className="w-3.5 h-3.5" />
                    Undo
                  </button>
                )}
              </div>

              {aiEditingBusy && (
                <div className="space-y-1.5 mv-slide-down" role="status" aria-live="polite">
                  <div className="relative w-full h-1 overflow-hidden rounded-full bg-emerald-500/15">
                    <div className="absolute inset-0 w-full h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 ai-progress-bar" />
                  </div>
                  <p className="text-xs text-base-content/60">
                    {fixingGrammar
                      ? "Fixing grammar in title and description..."
                      : "Generating a title from your description..."}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Title Input */}
          <div className="space-y-1">
            <input
              type="text"
              placeholder={note?.title || "Title"}
              readOnly={isTrashed}
              className="w-full p-0 text-xl font-bold tracking-tight bg-transparent border-none outline-none resize-none sm:text-2xl md:text-3xl text-base-content focus:ring-0 placeholder:text-base-content/30 focus:outline-none"
              value={note.title || ""}
              onChange={(e) => setNote({ ...note, title: e.target.value })}
            />
            <div className="h-[3px] w-full rounded-full bg-gradient-to-r from-emerald-500/50 via-teal-500/20 to-transparent mt-2" />
          </div>

          {/* Rich Markdown Editor + Voice-to-Note + Fix Grammar */}
          <div>
            <RichMarkdownEditor
              value={note.content || ""}
              onChange={(nextContent) => setNote({ ...note, content: nextContent })}
              readOnly={isTrashed}
              minHeightClass="min-h-[280px] sm:min-h-[380px]"
            />
          </div>

          {/* Tags */}
          <div>
            <TagInput
              tags={note.tags || []}
              onChange={(nextTags) => setNote((prev) => ({ ...prev, tags: nextTags }))}
              readOnly={isTrashed}
              disabled={saving}
            />
          </div>

          {/* Attachments Section */}
          <div className="pt-4 space-y-3 border-t border-base-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-base-content/70">
                Attachments ({totalAttachments}/{MAX_IMAGES}){" "}
                <span className="text-xs font-normal text-base-content/50">
                  (max 5 MB each, 15 MB total)
                </span>
              </span>
              {!isTrashed && (
                <>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={saving || totalAttachments >= MAX_IMAGES}
                    className="gap-2 btn btn-outline btn-xs sm:btn-sm"
                  >
                    <ImagePlusIcon className="w-4 h-4" />
                    Add Images
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    multiple
                    className="hidden"
                    onChange={handleImageSelect}
                  />
                </>
              )}
            </div>

            {totalAttachments > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3">
                {keptAttachments.map((att) => (
                  <div
                    key={att.publicId}
                    className="relative overflow-hidden border rounded-lg group aspect-video border-base-300 bg-base-200"
                  >
                    <a
                      href={att.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block w-full h-full"
                    >
                      <img
                        src={att.url}
                        alt="Note attachment"
                        className="object-cover w-full h-full transition-transform group-hover:scale-105"
                      />
                    </a>
                    {!isTrashed && (
                      <button
                        type="button"
                        onClick={() => handleRemoveExisting(att.publicId)}
                        aria-label="Remove attachment"
                        className="absolute p-1 text-white rounded-full top-1.5 right-1.5 bg-black/65 hover:bg-error"
                      >
                        <XIcon className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}

                {newImages.map((item) => (
                  <div
                    key={item.id}
                    className="relative overflow-hidden border rounded-lg border-primary/50 group aspect-video bg-base-200"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.file.name}
                      className="object-cover w-full h-full"
                    />
                    <span className="absolute bottom-1.5 left-1.5 badge badge-xs badge-primary">
                      New
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveNew(item.id)}
                      aria-label={`Remove ${item.file.name}`}
                      className="absolute p-1 text-white rounded-full top-1.5 right-1.5 bg-black/65 hover:bg-error"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </main>

      {/* Clean Print View (PDF export uses last saved version only) */}
      {savedNote && (
        <article className="hidden mv-print-view print:block">
          <h1 className="mv-print-title">{savedNote.title || "Untitled Note"}</h1>
          <div className="mv-print-meta">
            <span>
              {savedNote.updatedAt
                ? `Updated ${formatDate(new Date(savedNote.updatedAt))}`
                : savedNote.createdAt
                  ? `Created ${formatDate(new Date(savedNote.createdAt))}`
                  : ""}
            </span>
            {Array.isArray(savedNote.tags) && savedNote.tags.length > 0 && (
              <div className="mv-print-tags">
                {savedNote.tags.map((tag) => (
                  <span key={tag} className="mv-print-tag">
                    #{tag}
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="markdown-preview mv-print-content">
            <ReactMarkdown remarkPlugins={[remarkGfm]}>
              {savedNote.content || ""}
            </ReactMarkdown>
          </div>

          {Array.isArray(savedNote.attachments) && savedNote.attachments.length > 0 && (
            <div className="mv-print-images">
              {savedNote.attachments.map((att) => (
                <img
                  key={att.publicId || att.url}
                  src={att.url}
                  alt={savedNote.title || "Note attachment"}
                  className="mv-print-img"
                />
              ))}
            </div>
          )}
        </article>
      )}
    </div>
  );
}

import React, { useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'; 
import {
  ArrowLeftIcon,
  ImagePlusIcon,
  Loader2Icon,
  SparklesIcon,
  Undo2Icon,
  WandSparklesIcon,
  XIcon,
} from 'lucide-react'
import toast from 'react-hot-toast'; 
import api from '../lib/axios';
import {
  clearDraft,
  formatDraftTime,
  getDraftKey,
  hasDraftChanges,
  readDraft,
  saveDraft,
} from '../lib/drafts';
import Navbar from '../components/Navbar';
import RichMarkdownEditor from '../components/RichMarkdownEditor';
import TagInput from '../components/TagInput';
import { useDocumentSeo } from '../lib/seo';

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_TOTAL_IMAGE_BYTES = 15 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export default function CreatePage({ user, setUser }) {
  useDocumentSeo({
    title: "Create Note — MindVault",
    description: "Create a new private note in MindVault.",
    robots: "noindex, nofollow",
  });
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [tags, setTags] = React.useState([]);
  const [selectedImages, setSelectedImages] = React.useState([]);
  const [loading, setLoading] = React.useState(false);
  const [fixingGrammar, setFixingGrammar] = React.useState(false);
  const [suggestingTitle, setSuggestingTitle] = React.useState(false);
  const [previousDraft, setPreviousDraft] = React.useState(null);
  const userId = user?.id || user?._id || null;
  const draftKey = getDraftKey(userId);
  const [pendingDraft, setPendingDraft] = React.useState(() => {
    const existing = readDraft(draftKey);
    return existing && hasDraftChanges(existing, { title: "", content: "", tags: [] })
      ? existing
      : null;
  });
  const [draftSavedAt, setDraftSavedAt] = React.useState(null);

  const fileInputRef = useRef(null);
  const selectedImagesRef = useRef([]);
  const navigate = useNavigate();

  // Debounced autosave to localStorage (paused while Restore/Discard banner awaits choice)
  useEffect(() => {
    if (!draftKey || pendingDraft || loading) return undefined;
    const isEmpty = !title && !content && tags.length === 0;
    const timer = window.setTimeout(() => {
      if (isEmpty) {
        clearDraft(draftKey);
        setDraftSavedAt(null);
      } else if (saveDraft(draftKey, { title, content, tags })) {
        setDraftSavedAt(Date.now());
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [draftKey, pendingDraft, loading, title, content, tags]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title);
    setContent(pendingDraft.content);
    setTags(pendingDraft.tags);
    setPendingDraft(null);
    toast.success("Draft restored.");
  };

  const handleDiscardDraft = () => {
    clearDraft(draftKey);
    setPendingDraft(null);
    setDraftSavedAt(null);
    toast.success("Draft discarded.");
  };

  useEffect(() => {
    selectedImagesRef.current = selectedImages;
  }, [selectedImages]);

  useEffect(() => {
    return () => {
      selectedImagesRef.current.forEach((item) => URL.revokeObjectURL(item.previewUrl));
    };
  }, []);

  const handleImageSelect = (e) => {
    const incoming = Array.from(e.target.files || []);
    e.target.value = "";
    if (!incoming.length) return;

    const remainingSlots = MAX_IMAGES - selectedImages.length;
    if (remainingSlots <= 0) {
      toast.error(`You can attach up to ${MAX_IMAGES} images per note.`);
      return;
    }

    const valid = [];
    let runningTotalBytes = selectedImages.reduce((sum, item) => sum + (item.file?.size || 0), 0);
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
        toast.error(`Skipped "${file.name}": total attachments cannot exceed 15 MB.`);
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
      setSelectedImages((prev) => [...prev, ...valid]);
    }
  };

  const handleRemoveImage = (id) => {
    setSelectedImages((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleFixGrammar = async () => {
    if (!title.trim() && !content.trim()) {
      toast.error("Write a title or description first.");
      return;
    }

    const original = { title, content };
    setFixingGrammar(true);
    try {
      const res = await api.post("/api/notes/fix-grammar", original);
      const nextTitle = typeof res.data?.title === "string" ? res.data.title : title;
      const nextContent = typeof res.data?.content === "string" ? res.data.content : content;

      if (nextTitle.trim() === title.trim() && nextContent.trim() === content.trim()) {
        toast.success("Looks great! No grammar changes needed.");
      } else {
        setPreviousDraft(original);
        setTitle(nextTitle);
        setContent(nextContent);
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
    setTitle(previousDraft.title);
    setContent(previousDraft.content);
    setPreviousDraft(null);
    toast.success("Reverted title & description.");
  };

  const handleSuggestTitle = async () => {
    if (!content.trim()) {
      toast.error("Write a description first to suggest a title.");
      return;
    }

    setSuggestingTitle(true);
    try {
      const res = await api.post("/api/notes/suggest-title", { content });
      if (res.data?.title) {
        setTitle(res.data.title);
        toast.success("Title suggested!");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to suggest a title.");
    } finally {
      setSuggestingTitle(false);
    }
  };

  const aiBusy = fixingGrammar || suggestingTitle;

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!title.trim() || !content.trim()) {
      toast.error("All fields are required");
      return;
    }

    setLoading(true);
    try {
      if (selectedImages.length > 0) {
        const formData = new FormData();
        formData.append("title", title);
        formData.append("content", content);
        formData.append("tags", JSON.stringify(tags));
        selectedImages.forEach(({ file }) => formData.append("images", file));
        await api.post("/api/notes", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        await api.post("/api/notes", {
          title,
          content,
          tags,
        });
      }

      clearDraft(draftKey);
      setDraftSavedAt(null);
      toast.success("Note created successfully!");
      navigate("/");
    } catch (error) {
      console.log("Error creating note", error);
      if (error.response?.status === 429) {
        toast.error("Slow down! You're creating notes too fast", {
          duration: 4000,
          icon: "💀",
        });
      } else {
        toast.error(error.response?.data?.message || "Failed to create note");
      }
    } finally {
      setLoading(false);
    }
  };
  
    return (
      <div className="flex flex-col min-h-[100dvh]">
      <Navbar user={user} setUser={setUser} />
      <div className="container px-2.5 py-4 mx-auto sm:px-6 sm:py-8">
        <div className="max-w-4xl mx-auto">
          <Link to={"/"} className="gap-1.5 mb-3 sm:mb-6 -ml-1 sm:ml-0 btn btn-ghost btn-sm sm:btn-md">
            <ArrowLeftIcon className="size-4 sm:size-5" />
            Back to Notes
          </Link>

          <div className="border shadow-sm card rounded-2xl bg-base-100/85 backdrop-blur-md border-base-content/10 mv-fade-up">
            <div className="p-4 sm:p-8 card-body">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <div>
                  <h2 className="text-xl font-bold tracking-tight sm:text-2xl card-title">
                    Create New Note
                  </h2>
                  {draftSavedAt && !pendingDraft && (
                    <p className="mt-0.5 text-[11px] text-base-content/50" role="status" aria-live="polite">
                      Draft saved locally · {formatDraftTime(draftSavedAt)}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={handleFixGrammar}
                      disabled={aiBusy || (!title.trim() && !content.trim())}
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
                  <p className="text-[11px] leading-snug text-base-content/55">
                    Don&apos;t use AI tools on sensitive or personal information.
                  </p>
                </div>
              </div>

              {aiBusy && (
                <div className="mb-4 space-y-1.5 mv-slide-down" role="status" aria-live="polite">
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

              {pendingDraft && (
                <div
                  role="status"
                  className="flex flex-wrap items-center justify-between gap-3 p-3 mb-4 text-xs border rounded-xl border-amber-500/35 bg-amber-500/10 text-base-content mv-slide-down"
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

              <form onSubmit={handleSubmit}>
                <div className="mb-4 form-control">
                  <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                    <label className="py-0 label">
                      <span className="label-text">Title</span>
                    </label>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] leading-snug text-base-content/55">
                        Don&apos;t use AI tools on sensitive or personal information.
                      </span>
                      <button
                        type="button"
                        onClick={handleSuggestTitle}
                        disabled={aiBusy || !content.trim()}
                        title={
                          !content.trim()
                            ? "Write a description first to suggest a title"
                            : "Suggest a title based on your description"
                        }
                        className="inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium transition-colors border rounded-lg border-base-content/15 bg-base-200/60 hover:border-emerald-500/40 hover:text-emerald-500 disabled:opacity-45 disabled:cursor-not-allowed"
                      >
                        {suggestingTitle ? (
                          <Loader2Icon className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                        ) : (
                          <SparklesIcon className="w-3.5 h-3.5 text-emerald-500" />
                        )}
                        <span>{suggestingTitle ? "Suggesting..." : "Suggest Title"}</span>
                      </button>
                    </div>
                  </div>
                  <input
                    type="text"
                    placeholder="Note Title"
                    className="text-base input input-bordered sm:text-sm md:text-base"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="mb-4 form-control">
                  <label className="label">
                    <span className="label-text">Content</span>
                  </label>
                  <RichMarkdownEditor
                    value={content}
                    onChange={setContent}
                    minHeightClass="min-h-[260px] sm:min-h-[320px]"
                  />
                </div>

                <div className="mb-4 form-control">
                  <TagInput tags={tags} onChange={setTags} disabled={loading} />
                </div>

                  <div className="mb-6 form-control">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="label-text">
                        Attachments ({selectedImages.length}/{MAX_IMAGES}){" "}
                        <span className="text-xs text-base-content/50">
                          (max 5 MB each, 15 MB total)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={loading || selectedImages.length >= MAX_IMAGES}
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
                    </div>

                    {selectedImages.length > 0 && (
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                        {selectedImages.map((item) => (
                          <div
                            key={item.id}
                            className="relative overflow-hidden border rounded-lg group aspect-video border-base-300 bg-base-200 mv-scale-in"
                          >
                            <img
                              src={item.previewUrl}
                              alt={item.file.name}
                              className="object-cover w-full h-full"
                            />
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(item.id)}
                              aria-label={`Remove ${item.file.name}`}
                              className="absolute p-1 text-white transition-opacity rounded-full top-1.5 right-1.5 bg-black/65 hover:bg-error"
                            >
                              <XIcon className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="justify-end card-actions">
                    <button type="submit" className="w-full sm:w-auto btn btn-primary" disabled={loading}>
                      {loading ? "Creating..." : "Create Note"}
                    </button>
                  </div>
                </form>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
};

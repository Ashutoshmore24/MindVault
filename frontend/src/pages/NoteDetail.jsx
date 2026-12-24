import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import api from "../lib/axios.js";
import toast from "react-hot-toast";
import { ArrowLeftIcon, ImagePlusIcon, Loader2Icon, Trash2Icon, SaveIcon, XIcon } from "lucide-react";
import NotFoundPage from "../components/NotFoundPage.jsx";

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export default function NoteDetail() {
  const [note, setNote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [newImages, setNewImages] = useState([]);
  const [removePublicIds, setRemovePublicIds] = useState([]);

  const fileInputRef = useRef(null);
  const newImagesRef = useRef([]);
  const navigate = useNavigate();
  const { id } = useParams();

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
        console.log("Fetched note:", res.data);
        setNote(res.data.existingNote);
      } catch (error) {
        console.log("Error fetching note", error);
        toast.error("Failed to fetch the note");
      } finally {
        setLoading(false);
      }
    };

    fetchNote();
  }, [id]);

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
    for (const file of incoming) {
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        toast.error(`Skipped "${file.name}": only JPEG, PNG, WebP, or GIF allowed.`);
        continue;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        toast.error(`Skipped "${file.name}": must be 5 MB or smaller.`);
        continue;
      }
      if (valid.length >= remainingSlots) {
        toast.error(`Only ${MAX_IMAGES} images can be attached per note.`);
        break;
      }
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

  const handleDelete = async () => {
    if (!window.confirm("Are you sure you want to delete this note?")) return;

    try {
      await api.delete(`/api/notes/${id}`);
      toast.success("Note deleted successfully");
      navigate("/");
    } catch (error) {
      console.log("Error deleting note", error);
      toast.error("Failed to delete the note");
    }
  };

  const handleSave = async () => {
    if (!note?.title?.trim() || !note?.content?.trim()) {
      toast.error("Title and content cannot be empty");
      return;
    }
    setSaving(true);
    
    try {
      if (newImages.length > 0 || removePublicIds.length > 0) {
        const formData = new FormData();
        formData.append("title", note.title);
        formData.append("content", note.content);
        if (removePublicIds.length > 0) {
          formData.append("removePublicIds", JSON.stringify(removePublicIds));
        }
        newImages.forEach(({ file }) => formData.append("images", file));
        await api.put(`/api/notes/${id}`, formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        await api.put(`/api/notes/${id}`, {
          title: note.title,
          content: note.content,
        });
      }
      toast.success("Note updated successfully");
      navigate("/");
    } catch (error) {
      console.log("Error updating note", error);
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
    <div className="min-h-[100dvh] antialiased bg-base-200 text-base-content">
      {/* Top Floating Navigation Header */}
      <header className="sticky top-0 z-10 border-b backdrop-blur-md bg-base-100/80 border-base-300">
        <div className="flex items-center justify-between max-w-4xl gap-2 px-3 mx-auto h-14 sm:h-16 sm:px-6">
          <Link 
            to="/" 
            className="flex items-center gap-1.5 sm:gap-2 px-2 sm:px-3 py-1.5 rounded-btn text-base-content/80 hover:text-primary hover:bg-base-300/50 transition-all duration-200 text-sm font-medium group"
          >
            <ArrowLeftIcon className="w-4 h-4 transition-transform group-hover:-translate-x-0.5" />
            <span className="hidden sm:inline">Back to Notes</span>
            <span className="inline sm:hidden">Back</span>
          </Link>
          
          <div className="flex items-center gap-2 sm:gap-4">
            <button
              onClick={handleDelete}
              className="flex items-center gap-2 btn btn-ghost btn-sm text-error hover:bg-error/10"
            >
              <Trash2Icon className="w-4 h-4" />
              <span className="hidden sm:inline">Delete</span>
            </button>
            
            <button 
              onClick={handleSave} 
              className="flex items-center gap-2 btn btn-info btn-sm"
              disabled={saving}
            >
              {saving ? (
                <>
                  <Loader2Icon className="w-4 h-4 animate-spin" />
                  <span>Saving...</span>
                </>
              ) : (
                <>
                  <SaveIcon className="w-4 h-4" />
                  <span>Save Changes</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="max-w-4xl px-3 py-5 mx-auto sm:px-6 sm:py-10">
        <div className="p-4 space-y-5 border shadow-sm sm:p-8 sm:space-y-6 bg-base-100 rounded-box border-base-300 md:p-12">
          
          {/* Title Input */}
          <div className="space-y-1">
            <input
              type="text"
              placeholder={note?.title || "Title"}
              className="w-full p-0 text-2xl font-bold tracking-tight bg-transparent border-none outline-none resize-none md:text-3xl text-base-content focus:ring-0 placeholder:text-base-content/30 focus:outline-none"
              value={note.title || ""}
              onChange={(e) => setNote({ ...note, title: e.target.value })}
            />
            {/* Elegant separation line utilizing the primary color scheme subtly */}
            <div className="h-[4px] w-full bg-gradient-to-r from-warning/30 to-transparent mt-2" />
          </div>

          {/* Content Textarea */}
          <div>
            <textarea
              placeholder={note?.content || "Content..."}
              className="w-full min-h-[240px] sm:min-h-[320px] text-base md:text-lg leading-relaxed text-base-content/90 border-none outline-none focus:ring-0 placeholder:text-base-content/40 bg-transparent resize-none p-0 focus:outline-none"
              value={note.content || ""}
              onChange={(e) => setNote({ ...note, content: e.target.value })}
            />
          </div>

          {/* Attachments Section */}
          <div className="pt-4 space-y-3 border-t border-base-300">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-sm font-medium text-base-content/70">
                Attachments ({totalAttachments}/{MAX_IMAGES})
              </span>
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
            </div>

            {totalAttachments > 0 && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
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
                    <button
                      type="button"
                      onClick={() => handleRemoveExisting(att.publicId)}
                      aria-label="Remove attachment"
                      className="absolute p-1 text-white rounded-full top-1.5 right-1.5 bg-black/65 hover:bg-error"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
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
    </div>
  );
}

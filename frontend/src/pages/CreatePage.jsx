import React, { useEffect, useRef } from 'react'
import { useNavigate, Link } from 'react-router-dom'; 
import { ArrowLeftIcon, ImagePlusIcon, XIcon } from 'lucide-react'
import toast from 'react-hot-toast'; 
import api from '../lib/axios';
import Navbar from '../components/Navbar';

const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export default function CreatePage({ user, setUser }) {
  const [title, setTitle] = React.useState("");
  const [content, setContent] = React.useState("");
  const [selectedImages, setSelectedImages] = React.useState([]);
  const [loading, setLoading] = React.useState(false);

  const fileInputRef = useRef(null);
  const selectedImagesRef = useRef([]);
  const navigate = useNavigate();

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
        selectedImages.forEach(({ file }) => formData.append("images", file));
        await api.post("/api/notes", formData, {
          headers: { "Content-Type": "multipart/form-data" },
        });
      } else {
        await api.post("/api/notes", {
          title,
          content,
        });
      }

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
      <div className="container px-3 py-6 mx-auto sm:px-6 sm:py-8">
        <div className="max-w-2xl mx-auto">
          <Link to={"/"} className="gap-1.5 mb-4 sm:mb-6 btn btn-ghost btn-sm sm:btn-md">
            <ArrowLeftIcon className="size-4 sm:size-5" />
            Back to Notes
          </Link>

          <div className="border shadow-sm card rounded-2xl bg-base-100/85 backdrop-blur-md border-base-content/10">
            <div className="p-5 sm:p-8 card-body">
              <h2 className="mb-4 text-xl font-bold tracking-tight sm:text-2xl card-title">Create New Note</h2>
              <form onSubmit={handleSubmit}>
                <div className="mb-4 form-control">
                  <label className="label">
                    <span className="label-text">Title</span>
                  </label>
                  <input
                    type="text"
                    placeholder="Note Title"
                    className="input input-bordered"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </div>

                <div className="mb-4 form-control">
                  <label className="label">
                    <span className="label-text">Content</span>
                    </label>
                    <textarea
                      placeholder="Write your note here..."
                      className="h-32 textarea textarea-bordered"
                      value={content}
                      onChange={(e) => setContent(e.target.value)}
                    />
                  </div>

                  <div className="mb-6 form-control">
                    <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                      <span className="label-text">
                        Attachments ({selectedImages.length}/{MAX_IMAGES})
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
                            className="relative overflow-hidden border rounded-lg group aspect-video border-base-300 bg-base-200"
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

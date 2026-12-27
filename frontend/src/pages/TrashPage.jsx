import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeftIcon,
  ImageIcon,
  LoaderIcon,
  RotateCcwIcon,
  Trash2Icon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import RateLimitedUI from "../components/RateLimitedUI";
import api from "../lib/axios";
import { formatDate, stripMarkdown } from "../lib/utils";
import { useDocumentSeo } from "../lib/seo";

export default function TrashPage({ user, setUser }) {
  useDocumentSeo({
    title: "Recycle Bin — MindVault",
    description: "Restore or permanently delete MindVault notes.",
    robots: "noindex, nofollow",
  });
  const [trashedNotes, setTrashedNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [emptying, setEmptying] = useState(false);

  useEffect(() => {
    const fetchTrash = async () => {
      try {
        const res = await api.get("/api/notes/trash");
        setTrashedNotes(Array.isArray(res.data) ? res.data : []);
        setIsRateLimited(false);
      } catch (error) {
        if (error.response?.status === 429) {
          setIsRateLimited(true);
          toast.error("Rate limit exceeded. Please try again later.");
        } else {
          toast.error("Failed to load Recycle Bin");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchTrash();
  }, []);

  const handleRestore = async (id) => {
    setBusyId(id);
    try {
      await api.post(`/api/notes/${id}/restore`);
      setTrashedNotes((prev) => prev.filter((note) => note._id !== id));
      toast.success("Note restored to your vault");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to restore note");
    } finally {
      setBusyId(null);
    }
  };

  const handlePermanentDelete = async (id) => {
    if (!window.confirm("Permanently delete this note? This cannot be undone.")) return;

    setBusyId(id);
    try {
      await api.delete(`/api/notes/${id}/permanent`);
      setTrashedNotes((prev) => prev.filter((note) => note._id !== id));
      toast.success("Note permanently deleted");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to delete note");
    } finally {
      setBusyId(null);
    }
  };

  const handleEmptyTrash = async () => {
    if (trashedNotes.length === 0) return;
    if (
      !window.confirm(
        `Permanently delete all ${trashedNotes.length} note(s) in the Recycle Bin? This cannot be undone.`
      )
    ) {
      return;
    }

    setEmptying(true);
    try {
      await api.delete("/api/notes/trash/empty");
      setTrashedNotes([]);
      toast.success("Recycle Bin emptied");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to empty Recycle Bin");
    } finally {
      setEmptying(false);
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <Navbar user={user} setUser={setUser} />

      {isRateLimited && <RateLimitedUI />}

      <main className="flex-grow w-full pb-12 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-5xl px-3 py-5 mx-auto space-y-6 sm:px-6 sm:py-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-2 sm:items-center sm:gap-3">
              <Link to="/" className="gap-1.5 btn btn-ghost btn-sm sm:btn-md -ml-2 sm:ml-0 flex-shrink-0">
                <ArrowLeftIcon className="w-4 h-4" />
                Back
              </Link>
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 text-lg font-bold sm:text-2xl text-base-content">
                  <Trash2Icon className="flex-shrink-0 w-5 h-5 text-error" />
                  Recycle Bin
                </h1>
                <p className="text-xs sm:text-sm text-base-content/60">
                  Restore deleted notes or remove them permanently.
                </p>
              </div>
            </div>

            {trashedNotes.length > 0 && (
              <button
                type="button"
                onClick={handleEmptyTrash}
                disabled={emptying}
                className="w-full gap-2 sm:w-auto btn btn-error btn-outline btn-sm sm:btn-md"
              >
                {emptying ? (
                  <LoaderIcon className="w-4 h-4 animate-spin" />
                ) : (
                  <Trash2Icon className="w-4 h-4" />
                )}
                Empty Bin
              </button>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <LoaderIcon className="w-10 h-10 animate-spin text-primary" />
            </div>
          ) : trashedNotes.length === 0 ? (
            <div className="px-4 py-16 text-center border border-dashed rounded-2xl border-base-content/20 bg-base-100/50 text-base-content/60 mv-scale-in">
              <Trash2Icon className="w-10 h-10 mx-auto mb-3 opacity-40 mv-float" />
              <p className="text-lg font-medium">Recycle Bin is empty</p>
              <p className="mt-1 text-sm">
                Deleted notes will appear here so you can restore them anytime.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6 mv-stagger">
              {trashedNotes.map((note) => {
                const isBusy = busyId === note._id;
                return (
                  <div
                    key={note._id}
                    className="border shadow-sm rounded-2xl card bg-base-100/80 backdrop-blur-md border-base-content/10 mv-card-hover"
                  >
                    <div className="min-w-0 p-4 space-y-3 sm:p-5 card-body">
                      <div className="space-y-1">
                        <h2 className="text-base font-semibold break-words card-title text-base-content">
                          {note.title}
                        </h2>
                        <p className="text-sm break-words text-base-content/65 line-clamp-3">
                          {stripMarkdown(note.content)}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-base-content/50">
                        <span>
                          Deleted{" "}
                          {note.deletedAt
                            ? formatDate(new Date(note.deletedAt))
                            : "recently"}
                        </span>
                        {note.attachments?.length > 0 && (
                          <span className="gap-1 badge badge-ghost badge-xs">
                            <ImageIcon className="w-3 h-3" />
                            {note.attachments.length}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t sm:justify-end border-base-content/10">
                        <button
                          type="button"
                          onClick={() => handleRestore(note._id)}
                          disabled={isBusy}
                          className="flex-1 gap-1 sm:flex-none btn btn-success btn-outline btn-sm"
                        >
                          <RotateCcwIcon className="w-3.5 h-3.5" />
                          Restore
                        </button>
                        <button
                          type="button"
                          onClick={() => handlePermanentDelete(note._id)}
                          disabled={isBusy}
                          className="flex-1 gap-1 sm:flex-none btn btn-error btn-ghost btn-sm"
                        >
                          <Trash2Icon className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

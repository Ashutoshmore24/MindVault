import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArchiveIcon,
  ArchiveRestoreIcon,
  ArrowLeftIcon,
  ImageIcon,
  LoaderIcon,
  SparklesIcon,
  Trash2Icon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import RateLimitedUI from "../components/RateLimitedUI";
import api from "../lib/axios";
import { formatDate, stripMarkdown } from "../lib/utils";
import { useDocumentSeo } from "../lib/seo";

export default function ArchivePage({ user, setUser }) {
  useDocumentSeo({
    title: "Archive — MindVault",
    description: "View your archived MindVault notes.",
    robots: "noindex, nofollow",
  });
  const [archivedNotes, setArchivedNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    const fetchArchived = async () => {
      try {
        const res = await api.get("/api/notes/archived");
        setArchivedNotes(Array.isArray(res.data) ? res.data : []);
        setIsRateLimited(false);
      } catch (error) {
        if (error.response?.status === 429) {
          setIsRateLimited(true);
          toast.error("Rate limit exceeded. Please try again later.");
        } else {
          toast.error("Failed to load archived notes");
        }
      } finally {
        setLoading(false);
      }
    };

    fetchArchived();
  }, []);

  const handleUnarchive = async (id) => {
    setBusyId(id);
    try {
      await api.patch(`/api/notes/${id}/archive`, { isArchived: false });
      setArchivedNotes((prev) => prev.filter((note) => note._id !== id));
      toast.success("Note moved back to your vault");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to unarchive note");
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveToTrash = async (id) => {
    setBusyId(id);
    try {
      await api.delete(`/api/notes/${id}`);
      setArchivedNotes((prev) => prev.filter((note) => note._id !== id));
      toast.success("Moved to Recycle Bin");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to move note to Recycle Bin");
    } finally {
      setBusyId(null);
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
              <Link
                to="/"
                className="gap-1.5 btn btn-ghost btn-sm sm:btn-md -ml-2 sm:ml-0 flex-shrink-0"
              >
                <ArrowLeftIcon className="w-4 h-4" />
                Back
              </Link>
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 text-lg font-bold sm:text-2xl text-base-content">
                  <ArchiveIcon className="flex-shrink-0 w-5 h-5 text-indigo-400" />
                  Archive
                </h1>
                <p className="text-xs sm:text-sm text-base-content/60">
                  Keep notes out of your main vault without deleting them.
                </p>
              </div>
            </div>

            {archivedNotes.length > 0 && (
              <span className="inline-flex items-center self-start px-3 py-1 text-xs font-semibold border rounded-full sm:self-auto border-indigo-500/30 bg-indigo-500/10 text-indigo-400">
                {archivedNotes.length} {archivedNotes.length === 1 ? "note" : "notes"} archived
              </span>
            )}
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-20">
              <LoaderIcon className="w-10 h-10 animate-spin text-primary" />
            </div>
          ) : archivedNotes.length === 0 ? (
            <div className="px-4 py-16 text-center border border-dashed rounded-2xl border-base-content/20 bg-base-100/50 text-base-content/60 mv-scale-in">
              <ArchiveIcon className="w-10 h-10 mx-auto mb-3 opacity-40 mv-float" />
              <p className="text-lg font-medium">No archived notes</p>
              <p className="mt-1 text-sm">
                Archive notes you want to keep safe and revisit later without cluttering your vault.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6 mv-stagger">
              {archivedNotes.map((note) => {
                const isBusy = busyId === note._id;
                const coverUrl = note.attachments?.[0]?.url || "";
                return (
                  <div
                    key={note._id}
                    className="overflow-hidden border shadow-sm rounded-2xl card bg-base-100/80 backdrop-blur-md border-base-content/10 mv-card-hover"
                  >
                    {coverUrl && (
                      <Link to={`/notes/${note._id}`} className="block w-full overflow-hidden h-32 bg-base-200">
                        <img
                          src={coverUrl}
                          alt={note.title}
                          loading="lazy"
                          className="object-cover w-full h-full transition-transform duration-300 hover:scale-105"
                        />
                      </Link>
                    )}

                    <div className="flex flex-col flex-1 min-w-0 p-4 space-y-3 sm:p-5 card-body">
                      <Link to={`/notes/${note._id}`} className="space-y-1 group">
                        <h2 className="text-base font-semibold transition-colors break-words card-title text-base-content group-hover:text-emerald-500">
                          {note.title}
                        </h2>
                        <p className="text-sm break-words text-base-content/65 line-clamp-3">
                          {stripMarkdown(note.content)}
                        </p>
                      </Link>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-base-content/50">
                        <span>
                          Archived{" "}
                          {note.archivedAt
                            ? formatDate(new Date(note.archivedAt))
                            : "recently"}
                        </span>
                        {note.summary && (
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[10px] font-medium rounded-full bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                            <SparklesIcon className="w-2.5 h-2.5" />
                            Summary
                          </span>
                        )}
                        {note.attachments?.length > 0 && (
                          <span className="gap-1 badge badge-ghost badge-xs">
                            <ImageIcon className="w-3 h-3" />
                            {note.attachments.length}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-3 mt-auto border-t sm:justify-end border-base-content/10">
                        <button
                          type="button"
                          onClick={() => handleUnarchive(note._id)}
                          disabled={isBusy}
                          className="flex-1 gap-1.5 sm:flex-none btn btn-outline btn-sm border-indigo-500/40 text-indigo-400 hover:bg-indigo-500 hover:text-white hover:border-indigo-500"
                        >
                          <ArchiveRestoreIcon className="w-3.5 h-3.5" />
                          Unarchive
                        </button>
                        <button
                          type="button"
                          onClick={() => handleMoveToTrash(note._id)}
                          disabled={isBusy}
                          title="Move to Recycle Bin"
                          aria-label="Move to Recycle Bin"
                          className="flex-1 gap-1 sm:flex-none btn btn-error btn-ghost btn-sm"
                        >
                          <Trash2Icon className="w-3.5 h-3.5" />
                          Trash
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

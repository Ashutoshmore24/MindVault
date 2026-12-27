import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ChevronDownIcon,
  LoaderIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  XIcon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import RateLimitedUI from "../components/RateLimitedUI";
import NoteCard from "../components/NoteCard";
import api from "../lib/axios";
import { useDocumentSeo } from "../lib/seo";

const SEARCH_DEBOUNCE_MS = 300;
const NOTES_PER_PAGE = 9;

const sortNotes = (list) =>
  [...list].sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;
    const timeDiff =
      new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
    if (timeDiff !== 0) return timeDiff;
    return String(b._id || "").localeCompare(String(a._id || ""));
  });

const mergeUniqueNotes = (existing, incoming) => {
  const byId = new Map();
  for (const item of existing) byId.set(item._id, item);
  for (const item of incoming) byId.set(item._id, item);
  return sortNotes(Array.from(byId.values()));
};

const HomePage = ({ user, setUser }) => {
  useDocumentSeo({
    title: "Your Vault — MindVault",
    description: "Manage your private MindVault notes.",
    robots: "noindex, nofollow",
  });
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);

  const [pagination, setPagination] = useState({
    page: 1,
    limit: NOTES_PER_PAGE,
    total: 0,
    pinnedCount: 0,
    totalPages: 1,
    hasMore: false,
  });

  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searchVisibleCount, setSearchVisibleCount] = useState(NOTES_PER_PAGE);
  const [searching, setSearching] = useState(false);
  const [searchEngine, setSearchEngine] = useState(null);

  const [searchParams, setSearchParams] = useSearchParams();
  const filterParam = searchParams.get("filter");
  const isSummarizedFilter = filterParam === "summarized";
  const lastQueryRef = useRef("");

  const trimmedQuery = searchQuery.trim();
  const firstName = (user?.name || "").trim().split(/\s+/)[0];

  const fetchNotesPage = useCallback(
    async ({ targetPage = 1, append = false, mode = "initial" } = {}) => {
      if (mode === "initial") setLoading(true);
      else if (mode === "more") setLoadingMore(true);

      try {
        const params = {
          page: targetPage,
          limit: NOTES_PER_PAGE,
        };
        if (isSummarizedFilter) {
          params.filter = "summarized";
        }

        const res = await api.get("/api/notes", { params });
        const incoming = Array.isArray(res.data?.notes)
          ? res.data.notes
          : Array.isArray(res.data)
            ? res.data
            : [];
        const meta = res.data?.pagination || {
          page: 1,
          limit: NOTES_PER_PAGE,
          total: incoming.length,
          pinnedCount: incoming.filter((n) => n.isPinned).length,
          totalPages: 1,
          hasMore: false,
        };

        if (append) {
          setNotes((prev) => mergeUniqueNotes(prev, incoming));
        } else {
          setNotes(sortNotes(incoming));
        }

        setPagination(meta);
        setIsRateLimited(false);
      } catch (error) {
        console.log("Error fetching notes", error);
        if (error.response?.status === 429) {
          setIsRateLimited(true);
          toast.error("Rate limit exceeded. Please try again later.");
        } else {
          toast.error("Failed to load notes");
        }
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [isSummarizedFilter]
  );

  useEffect(() => {
    let cancelled = false;

    const loadInitialNotes = async () => {
      try {
        const params = {
          page: 1,
          limit: NOTES_PER_PAGE,
        };
        if (isSummarizedFilter) {
          params.filter = "summarized";
        }

        const res = await api.get("/api/notes", { params });
        if (cancelled) return;

        const incoming = Array.isArray(res.data?.notes)
          ? res.data.notes
          : Array.isArray(res.data)
            ? res.data
            : [];
        const meta = res.data?.pagination || {
          page: 1,
          limit: NOTES_PER_PAGE,
          total: incoming.length,
          pinnedCount: incoming.filter((n) => n.isPinned).length,
          totalPages: 1,
          hasMore: false,
        };

        setNotes(sortNotes(incoming));
        setPagination(meta);
        setIsRateLimited(false);
      } catch (error) {
        if (cancelled) return;
        console.log("Error fetching notes", error);
        if (error.response?.status === 429) {
          setIsRateLimited(true);
          toast.error("Rate limit exceeded. Please try again later.");
        } else {
          toast.error("Failed to load notes");
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    loadInitialNotes();
    return () => {
      cancelled = true;
    };
  }, [isSummarizedFilter]);

  useEffect(() => {
    if (!trimmedQuery) {
      lastQueryRef.current = "";
      return undefined;
    }

    if (lastQueryRef.current === trimmedQuery) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get("/api/notes/search", {
          params: { q: trimmedQuery },
          signal: controller.signal,
        });
        lastQueryRef.current = trimmedQuery;
        setSearchResults(Array.isArray(res.data?.notes) ? res.data.notes : []);
        setSearchVisibleCount(NOTES_PER_PAGE);
        setSearchEngine(res.data?.engine || null);
        setIsRateLimited(false);
      } catch (error) {
        if (error.name === "CanceledError" || error.code === "ERR_CANCELED") {
          return;
        }
        if (error.response?.status === 429) {
          setIsRateLimited(true);
          toast.error("Rate limit exceeded. Please try again later.");
        } else {
          const lower = trimmedQuery.toLowerCase();
          setSearchResults(
            notes.filter(
              (note) =>
                note.title?.toLowerCase().includes(lower) ||
                note.content?.toLowerCase().includes(lower)
            )
          );
          setSearchVisibleCount(NOTES_PER_PAGE);
          setSearchEngine("local");
        }
      } finally {
        if (!controller.signal.aborted) {
          setSearching(false);
        }
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [trimmedQuery, notes]);

  const handleSetNotes = (updater) => {
    setNotes(updater);
    setSearchResults((prev) => (prev === null ? null : updater(prev)));
  };

  const handleTogglePin = (updatedNote) => {
    const prevNote = notes.find((item) => item._id === updatedNote._id);
    const pinDelta =
      prevNote && prevNote.isPinned !== updatedNote.isPinned
        ? updatedNote.isPinned
          ? 1
          : -1
        : 0;

    setNotes((prev) =>
      sortNotes(prev.map((item) => (item._id === updatedNote._id ? updatedNote : item)))
    );
    if (pinDelta !== 0) {
      setPagination((prev) => ({
        ...prev,
        pinnedCount: Math.max(0, prev.pinnedCount + pinDelta),
      }));
    }
    setSearchResults((prev) =>
      prev === null
        ? null
        : prev.map((item) => (item._id === updatedNote._id ? updatedNote : item))
    );
  };

  const handleDeleteNote = (deletedId, wasPinned) => {
    const remainingLocalCount = notes.filter((item) => item._id !== deletedId).length;
    setNotes((prev) => prev.filter((item) => item._id !== deletedId));
    setSearchResults((prev) =>
      prev === null ? null : prev.filter((item) => item._id !== deletedId)
    );

    const nextTotal = Math.max(0, pagination.total - 1);
    const nextTotalPages = Math.max(1, Math.ceil(nextTotal / pagination.limit));
    setPagination((prev) => ({
      ...prev,
      total: nextTotal,
      pinnedCount: wasPinned ? Math.max(0, prev.pinnedCount - 1) : prev.pinnedCount,
      totalPages: nextTotalPages,
      hasMore: prev.page < nextTotalPages,
    }));

    // If user removed the last note on a page > 1, reload page 1 cleanly
    if (!trimmedQuery && remainingLocalCount === 0 && pagination.page > 1) {
      fetchNotesPage({
        targetPage: 1,
        append: false,
        mode: "initial",
      });
    }
  };

  const handleLoadMore = () => {
    if (trimmedQuery) {
      setSearchVisibleCount((prev) => prev + NOTES_PER_PAGE);
      return;
    }
    if (!pagination.hasMore || loadingMore) return;
    fetchNotesPage({
      targetPage: pagination.page + 1,
      append: true,
      mode: "more",
    });
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    setSearchResults(null);
    setSearchVisibleCount(NOTES_PER_PAGE);
    setSearchEngine(null);
    setSearching(false);
  };

  const rawSearchNotes = isSummarizedFilter
    ? (searchResults ?? []).filter((note) => Boolean(note.summary || note.hasSummary))
    : (searchResults ?? []);
  const displayedSearchNotes = rawSearchNotes.slice(0, searchVisibleCount);
  const searchHasMore = rawSearchNotes.length > searchVisibleCount;

  const pinnedNotes =
    trimmedQuery || isSummarizedFilter ? [] : notes.filter((note) => note.isPinned);
  const unpinnedNotes = trimmedQuery
    ? displayedSearchNotes
    : isSummarizedFilter
      ? notes
      : notes.filter((note) => !note.isPinned);

  const isWaitingForSearch = Boolean(trimmedQuery && (searching || searchResults === null));
  const hasMoreToLoad = trimmedQuery ? searchHasMore : pagination.hasMore;

  const clearSummarizedFilter = () => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete("filter");
    setSearchParams(next);
  };

  const engineLabel =
    searchEngine === "elasticsearch"
      ? "Elasticsearch"
      : searchEngine === "mongodb-fallback" || searchEngine === "mongodb"
        ? "Standard search"
        : searchEngine === "local"
          ? "Local filter"
          : null;

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <Navbar user={user} setUser={setUser} />

      <div className="flex-grow w-full overflow-y-auto no-scrollbar">
        <div className="w-full max-w-6xl px-3 py-6 mx-auto space-y-6 sm:px-6 sm:py-8">
          {isRateLimited && <RateLimitedUI />}

          {/* Workspace Header + Search */}
          <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between mv-fade-up">
            <div>
              <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl text-base-content">
                {firstName ? `${firstName}'s Vault` : "Your Vault"}
              </h1>
              <div className="flex flex-wrap items-center gap-2 mt-1">
                <p className="text-sm text-base-content/60">
                  {loading
                    ? "Syncing your notes..."
                    : isSummarizedFilter
                      ? `${pagination.total} summarized ${
                          pagination.total === 1 ? "note" : "notes"
                        }`
                      : `${pagination.total} ${pagination.total === 1 ? "note" : "notes"}${
                          pagination.pinnedCount > 0
                            ? ` · ${pagination.pinnedCount} pinned`
                            : ""
                        }`}
                </p>
                {isSummarizedFilter && (
                  <button
                    type="button"
                    onClick={clearSummarizedFilter}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20"
                  >
                    <SparklesIcon className="w-3 h-3" />
                    Summarized only
                    <XIcon className="w-3 h-3 ml-0.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="w-full md:max-w-md">
              <div className="relative">
                <SearchIcon className="absolute w-4 h-4 -translate-y-1/2 pointer-events-none left-3.5 top-1/2 text-base-content/45" />
                <input
                  type="text"
                  placeholder="Search notes (typo-tolerant)..."
                  aria-label="Search notes"
                  value={searchQuery}
                  onChange={(e) => {
                    const nextValue = e.target.value;
                    setSearchQuery(nextValue);
                    if (!nextValue.trim()) {
                      setSearchResults(null);
                      setSearchVisibleCount(NOTES_PER_PAGE);
                      setSearchEngine(null);
                      setSearching(false);
                    }
                  }}
                  className="w-full h-11 pl-10 pr-10 text-base transition-all border shadow-sm sm:text-sm rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10 text-base-content placeholder:text-base-content/45 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                />

                <div className="absolute flex items-center gap-1 -translate-y-1/2 right-2.5 top-1/2">
                  {searching && (
                    <LoaderIcon className="w-4 h-4 text-emerald-500 animate-spin" />
                  )}
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear search"
                      className="flex items-center justify-center w-6 h-6 transition-colors rounded-full text-base-content/55 hover:bg-base-200 hover:text-base-content"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {trimmedQuery && !isWaitingForSearch && !isRateLimited && (
                <div className="flex flex-wrap items-center justify-between gap-2 px-1 mt-2 text-xs text-base-content/60 mv-slide-down">
                  <span>
                    {rawSearchNotes.length}{" "}
                    {rawSearchNotes.length === 1 ? "result" : "results"} for &ldquo;{trimmedQuery}
                    &rdquo;
                  </span>
                  {engineLabel && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-medium bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                      <SparklesIcon className="w-3 h-3" />
                      {engineLabel}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Content States */}
          {(loading || (isWaitingForSearch && !isRateLimited)) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="p-5 space-y-3 border rounded-2xl border-base-content/10 bg-base-100/50 animate-pulse"
                >
                  <div className="w-2/3 h-5 rounded-md bg-base-content/10" />
                  <div className="w-full h-3 rounded bg-base-content/10" />
                  <div className="w-5/6 h-3 rounded bg-base-content/10" />
                  <div className="w-1/3 h-3 mt-4 rounded bg-base-content/10" />
                </div>
              ))}
            </div>
          )}

          {!loading &&
            !isWaitingForSearch &&
            !isRateLimited &&
            !trimmedQuery &&
            !isSummarizedFilter &&
            pagination.total === 0 && (
              <div className="flex flex-col items-center px-6 py-16 text-center border border-dashed rounded-2xl border-base-content/15 bg-base-100/50 backdrop-blur-sm mv-scale-in">
                <div className="flex items-center justify-center w-12 h-12 mb-4 border rounded-2xl bg-emerald-500/10 border-emerald-500/25 mv-float">
                  <SparklesIcon className="w-5 h-5 text-emerald-500" />
                </div>
                <p className="text-lg font-semibold text-base-content">Your vault is empty</p>
                <p className="max-w-sm mt-1 text-sm text-base-content/60">
                  Capture your first idea, attach images, or summarize notes instantly with Gemini.
                </p>
                <Link
                  to="/create"
                  className="inline-flex items-center gap-1.5 h-10 px-4 mt-5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-sm transition-colors"
                >
                  <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                  Create your first note
                </Link>
              </div>
            )}

          {!loading &&
            !isWaitingForSearch &&
            !isRateLimited &&
            !trimmedQuery &&
            pinnedNotes.length > 0 && (
              <section className="space-y-3">
                <h2 className="flex items-center gap-1.5 text-xs font-semibold tracking-wider uppercase text-base-content/55">
                  <PinIcon className="w-3.5 h-3.5 text-amber-500 fill-current" />
                  Pinned ({pinnedNotes.length}
                  {pagination.pinnedCount > pinnedNotes.length
                    ? ` of ${pagination.pinnedCount}`
                    : ""}
                  )
                </h2>
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5 mv-stagger">
                  {pinnedNotes.map((note) => (
                    <NoteCard
                      key={note._id}
                      note={note}
                      setNotes={handleSetNotes}
                      onTogglePin={handleTogglePin}
                      onArchiveNote={handleDeleteNote}
                      onDeleteNote={handleDeleteNote}
                    />
                  ))}
                </div>
              </section>
            )}

          {!loading &&
            !isWaitingForSearch &&
            !isRateLimited &&
            (trimmedQuery || isSummarizedFilter || unpinnedNotes.length > 0) && (
              <section className="space-y-3">
                {!trimmedQuery && !isSummarizedFilter && pinnedNotes.length > 0 && (
                  <h2 className="text-xs font-semibold tracking-wider uppercase text-base-content/55">
                    Other Notes ({unpinnedNotes.length})
                  </h2>
                )}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5 mv-stagger">
                  {unpinnedNotes.length > 0 ? (
                    unpinnedNotes.map((note) => (
                      <NoteCard
                        key={note._id}
                        note={note}
                        setNotes={handleSetNotes}
                        onTogglePin={handleTogglePin}
                        onArchiveNote={handleDeleteNote}
                        onDeleteNote={handleDeleteNote}
                      />
                    ))
                  ) : (
                    <div className="px-4 text-center border border-dashed py-14 col-span-full border-base-content/15 bg-base-100/50 rounded-2xl">
                      <p className="text-sm sm:text-base text-base-content/60">
                        {isSummarizedFilter
                          ? "No summarized notes yet. Open any note and click Summarize Note."
                          : "No matching thoughts found in your vault."}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}

          {/* Minimal Load More Button */}
          {!loading && !isWaitingForSearch && !isRateLimited && hasMoreToLoad && (
            <div className="flex justify-center pt-2 pb-10">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="group inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-semibold transition-colors border rounded-2xl border-emerald-500/35 bg-emerald-500/10 hover:bg-emerald-500 hover:text-slate-950 text-emerald-500 disabled:opacity-60 mv-btn-press"
              >
                {loadingMore ? (
                  <LoaderIcon className="w-4 h-4 animate-spin" />
                ) : (
                  <ChevronDownIcon className="w-4 h-4 transition-transform duration-200 group-hover:translate-y-0.5" />
                )}
                <span>Load More</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HomePage;

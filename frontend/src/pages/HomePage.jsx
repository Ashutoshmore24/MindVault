import { useState, useEffect, useRef, useCallback } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ChevronDownIcon,
  ImageIcon,
  LoaderIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SlidersHorizontalIcon,
  SparklesIcon,
  TagIcon,
  XIcon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import RateLimitedUI from "../components/RateLimitedUI";
import NoteCard from "../components/NoteCard";
import api from "../lib/axios";
import { useDocumentSeo } from "../lib/seo";

const SEARCH_DEBOUNCE_MS = 300;
const NOTES_PER_PAGE = 9;

const sortNotes = (list, sortBy = "created") =>
  [...list].sort((a, b) => {
    const pinDiff = Number(Boolean(b.isPinned)) - Number(Boolean(a.isPinned));
    if (pinDiff !== 0) return pinDiff;

    if (sortBy === "title") {
      const titleDiff = String(a.title || "").localeCompare(
        String(b.title || ""),
        "en",
        { sensitivity: "base" }
      );
      if (titleDiff !== 0) return titleDiff;
    } else if (sortBy === "updated") {
      const updatedDiff =
        new Date(b.updatedAt || b.createdAt || 0).getTime() -
        new Date(a.updatedAt || a.createdAt || 0).getTime();
      if (updatedDiff !== 0) return updatedDiff;
    } else {
      const createdDiff =
        new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      if (createdDiff !== 0) return createdDiff;
    }

    return String(b._id || "").localeCompare(String(a._id || ""));
  });

const mergeUniqueNotes = (existing, incoming, sortBy = "created") => {
  const byId = new Map();
  for (const item of existing) byId.set(item._id, item);
  for (const item of incoming) byId.set(item._id, item);
  return sortNotes(Array.from(byId.values()), sortBy);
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
  const [searchFallback, setSearchFallback] = useState(false);

  const [searchParams, setSearchParams] = useSearchParams();
  const filterParam = searchParams.get("filter");
  const isSummarizedFilter =
    filterParam === "summarized" || searchParams.get("summarized") === "1";
  const isPinnedFilter = searchParams.get("pinned") === "1";
  const isImagesFilter = searchParams.get("images") === "1";
  const activeTag = (searchParams.get("tag") || "").trim().toLowerCase();
  const smartSearch = searchParams.get("mode") === "smart";
  const rawSort = searchParams.get("sort");
  const sortBy = rawSort === "updated" || rawSort === "title" ? rawSort : "created";
  const hasExplicitSort = rawSort === "updated" || rawSort === "title";
  const activeFilterCount =
    Number(isSummarizedFilter) +
    Number(isPinnedFilter) +
    Number(isImagesFilter) +
    Number(Boolean(activeTag));
  const hasActiveFilters = activeFilterCount > 0;

  const [filtersOpen, setFiltersOpen] = useState(false);
  const [availableTags, setAvailableTags] = useState([]);
  const lastSearchKeyRef = useRef("");

  const trimmedQuery = searchQuery.trim();
  const firstName = (user?.name || "").trim().split(/\s+/)[0];

  const fetchAvailableTags = useCallback(async () => {
    try {
      const res = await api.get("/api/notes/tags");
      setAvailableTags(Array.isArray(res.data?.tags) ? res.data.tags : []);
    } catch {
      // Keep existing tags list if tag counts request fails
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api
      .get("/api/notes/tags")
      .then((res) => {
        if (!cancelled) {
          setAvailableTags(Array.isArray(res.data?.tags) ? res.data.tags : []);
        }
      })
      .catch(() => {
        // Keep existing tags list if tag counts request fails
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const buildFilterParams = useCallback(() => {
    const params = {};
    if (isSummarizedFilter) params.summarized = "1";
    if (isPinnedFilter) params.pinned = "1";
    if (isImagesFilter) params.images = "1";
    if (activeTag) params.tag = activeTag;
    if (sortBy && sortBy !== "created") params.sort = sortBy;
    return params;
  }, [isSummarizedFilter, isPinnedFilter, isImagesFilter, activeTag, sortBy]);

  const fetchNotesPage = useCallback(
    async ({ targetPage = 1, append = false, mode = "initial" } = {}) => {
      if (mode === "initial") setLoading(true);
      else if (mode === "more") setLoadingMore(true);

      try {
        const params = {
          page: targetPage,
          limit: NOTES_PER_PAGE,
          ...buildFilterParams(),
        };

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
          setNotes((prev) => mergeUniqueNotes(prev, incoming, sortBy));
        } else {
          setNotes(sortNotes(incoming, sortBy));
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
    [buildFilterParams, sortBy]
  );

  useEffect(() => {
    let cancelled = false;

    const loadInitialNotes = async () => {
      try {
        const params = {
          page: 1,
          limit: NOTES_PER_PAGE,
          ...buildFilterParams(),
        };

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

        setNotes(sortNotes(incoming, sortBy));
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
  }, [buildFilterParams, sortBy]);

  useEffect(() => {
    if (!trimmedQuery) {
      lastSearchKeyRef.current = "";
      return undefined;
    }

    const searchKey = `${trimmedQuery}::${activeTag}::${isSummarizedFilter}::${isPinnedFilter}::${isImagesFilter}::${sortBy}::${smartSearch ? "smart" : "kw"}`;
    if (lastSearchKeyRef.current === searchKey) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const params = {
          q: trimmedQuery,
          ...buildFilterParams(),
        };
        if (smartSearch) {
          params.mode = "smart";
        }
        const res = await api.get("/api/notes/search", {
          params,
          signal: controller.signal,
        });
        lastSearchKeyRef.current = searchKey;
        setSearchResults(Array.isArray(res.data?.notes) ? res.data.notes : []);
        setSearchVisibleCount(NOTES_PER_PAGE);
        setSearchEngine(res.data?.engine || null);
        setSearchFallback(Boolean(res.data?.fallback));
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
            sortNotes(
              notes.filter((note) => {
                if (isSummarizedFilter && !(note.summary || note.hasSummary)) return false;
                if (isPinnedFilter && !note.isPinned) return false;
                if (
                  isImagesFilter &&
                  !(note.attachments?.length > 0 || note.attachmentCount > 0)
                ) {
                  return false;
                }
                const matchesTagFilter =
                  !activeTag || (Array.isArray(note.tags) && note.tags.includes(activeTag));
                if (!matchesTagFilter) return false;
                return (
                  note.title?.toLowerCase().includes(lower) ||
                  note.content?.toLowerCase().includes(lower) ||
                  (Array.isArray(note.tags) &&
                    note.tags.some((t) => t.toLowerCase().includes(lower)))
                );
              }),
              sortBy
            )
          );
          setSearchVisibleCount(NOTES_PER_PAGE);
          setSearchEngine("local");
          setSearchFallback(smartSearch);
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
  }, [
    trimmedQuery,
    activeTag,
    isSummarizedFilter,
    isPinnedFilter,
    isImagesFilter,
    sortBy,
    smartSearch,
    buildFilterParams,
    notes,
  ]);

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
      sortNotes(
        prev.map((item) => (item._id === updatedNote._id ? updatedNote : item)),
        sortBy
      )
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
        : sortNotes(
            prev.map((item) => (item._id === updatedNote._id ? updatedNote : item)),
            sortBy
          )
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

    // Keep tag counts accurate after archive/trash
    fetchAvailableTags();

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

  const filteredSearchNotes = (searchResults ?? []).filter((note) => {
    if (isSummarizedFilter && !(note.summary || note.hasSummary)) return false;
    if (isPinnedFilter && !note.isPinned) return false;
    if (isImagesFilter && !(note.attachments?.length > 0 || note.attachmentCount > 0)) {
      return false;
    }
    if (activeTag && !(Array.isArray(note.tags) && note.tags.includes(activeTag))) return false;
    return true;
  });
  // Preserve relevance order for Smart search and Atlas Search unless user explicitly chose a sort
  const rawSearchNotes =
    (searchEngine === "vector" || searchEngine === "atlas-search") && !hasExplicitSort
      ? filteredSearchNotes
      : sortNotes(filteredSearchNotes, sortBy);
  const displayedSearchNotes = rawSearchNotes.slice(0, searchVisibleCount);
  const searchHasMore = rawSearchNotes.length > searchVisibleCount;

  const pinnedNotes =
    trimmedQuery || hasActiveFilters ? [] : notes.filter((note) => note.isPinned);
  const unpinnedNotes = trimmedQuery
    ? displayedSearchNotes
    : hasActiveFilters
      ? notes
      : notes.filter((note) => !note.isPinned);

  const isWaitingForSearch = Boolean(trimmedQuery && (searching || searchResults === null));
  const hasMoreToLoad = trimmedQuery ? searchHasMore : pagination.hasMore;

  const toggleBooleanFilter = (key) => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    if (key === "summarized") {
      if (isSummarizedFilter) {
        next.delete("filter");
        next.delete("summarized");
      } else {
        next.set("summarized", "1");
      }
    } else if (next.get(key) === "1") {
      next.delete(key);
    } else {
      next.set(key, "1");
    }
    setSearchParams(next);
  };

  const clearSummarizedFilter = () => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete("filter");
    next.delete("summarized");
    setSearchParams(next);
  };

  const clearBooleanFilter = (key) => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete("filter");
    next.delete("summarized");
    next.delete("pinned");
    next.delete("images");
    next.delete("tag");
    setSearchParams(next);
  };

  const handleTagClick = (tag) => {
    const normalized = String(tag || "").trim().toLowerCase();
    if (!normalized) return;
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    if (activeTag === normalized) {
      next.delete("tag");
    } else {
      next.set("tag", normalized);
    }
    setSearchParams(next);
  };

  const clearTagFilter = () => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete("tag");
    setSearchParams(next);
  };

  const handleSortChange = (nextSort) => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    if (nextSort === "created") {
      next.delete("sort");
    } else {
      next.set("sort", nextSort);
    }
    setSearchParams(next);
  };

  const handleToggleSmartSearch = () => {
    const next = new URLSearchParams(searchParams);
    if (smartSearch) {
      next.delete("mode");
    } else {
      next.set("mode", "smart");
    }
    lastSearchKeyRef.current = "";
    setSearchParams(next);
  };

  const engineLabel =
    searchEngine === "vector"
      ? "Smart search"
      : searchEngine === "atlas-search"
        ? searchFallback
          ? "Atlas Search (fallback)"
          : "Atlas Search"
        : searchEngine === "mongodb-fallback" || searchEngine === "mongodb"
          ? searchFallback
            ? "Standard search (fallback)"
            : "Standard search"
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
                    : hasActiveFilters
                      ? `${pagination.total} matching ${
                          pagination.total === 1 ? "note" : "notes"
                        }`
                      : `${pagination.total} ${pagination.total === 1 ? "note" : "notes"}${
                          pagination.pinnedCount > 0
                            ? ` · ${pagination.pinnedCount} pinned`
                            : ""
                        }`}
                </p>
                {isPinnedFilter && (
                  <button
                    type="button"
                    onClick={() => clearBooleanFilter("pinned")}
                    aria-label="Clear pinned filter"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-amber-500/30 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20"
                  >
                    <PinIcon className="w-3 h-3 fill-current" />
                    Pinned
                    <XIcon className="w-3 h-3 ml-0.5" />
                  </button>
                )}
                {isSummarizedFilter && (
                  <button
                    type="button"
                    onClick={clearSummarizedFilter}
                    aria-label="Clear summarized filter"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20"
                  >
                    <SparklesIcon className="w-3 h-3" />
                    Summarized
                    <XIcon className="w-3 h-3 ml-0.5" />
                  </button>
                )}
                {isImagesFilter && (
                  <button
                    type="button"
                    onClick={() => clearBooleanFilter("images")}
                    aria-label="Clear images filter"
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-sky-500/30 bg-sky-500/10 text-sky-500 hover:bg-sky-500/20"
                  >
                    <ImageIcon className="w-3 h-3" />
                    With images
                    <XIcon className="w-3 h-3 ml-0.5" />
                  </button>
                )}
                {activeTag && (
                  <button
                    type="button"
                    onClick={clearTagFilter}
                    aria-label={`Clear tag filter ${activeTag}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20"
                  >
                    <TagIcon className="w-3 h-3" />
                    #{activeTag}
                    <XIcon className="w-3 h-3 ml-0.5" />
                  </button>
                )}
              </div>
            </div>

            <div className="w-full md:max-w-xl">
              <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <div className="relative flex-1 min-w-[200px]">
                  <SearchIcon className="absolute w-4 h-4 -translate-y-1/2 pointer-events-none left-3.5 top-1/2 text-base-content/45" />
                  <input
                    type="text"
                    placeholder={
                      smartSearch
                        ? "Search by meaning (Smart search)..."
                        : "Search notes (typo-tolerant)..."
                    }
                    aria-label="Search notes"
                    value={searchQuery}
                    onChange={(e) => {
                      const nextValue = e.target.value;
                      setSearchQuery(nextValue);
                      if (!nextValue.trim()) {
                        setSearchResults(null);
                        setSearchVisibleCount(NOTES_PER_PAGE);
                        setSearchEngine(null);
                        setSearchFallback(false);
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

                <button
                  type="button"
                  onClick={handleToggleSmartSearch}
                  aria-pressed={smartSearch}
                  title="Search by meaning using vector embeddings (falls back to keyword search on error)"
                  className={`inline-flex items-center justify-center flex-shrink-0 gap-1.5 h-11 px-3 text-sm font-medium transition-colors border shadow-sm rounded-2xl backdrop-blur-md mv-btn-press ${
                    smartSearch
                      ? "border-violet-500/50 bg-violet-500/15 text-violet-400"
                      : "border-base-content/10 bg-base-100/80 text-base-content/75 hover:text-base-content hover:border-base-content/25"
                  }`}
                >
                  <SparklesIcon className="w-4 h-4" />
                  <span className="hidden lg:inline">Smart search</span>
                  <span className="lg:hidden">Smart</span>
                </button>

                <select
                  aria-label="Sort notes"
                  value={sortBy}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="flex-shrink-0 h-11 px-3 text-sm font-medium transition-colors border shadow-sm cursor-pointer rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10 text-base-content/85 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
                >
                  <option value="created">Newest</option>
                  <option value="updated">Updated</option>
                  <option value="title">Title (A–Z)</option>
                </select>

                <button
                  type="button"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-expanded={filtersOpen}
                  aria-controls="vault-filter-panel"
                  className={`inline-flex items-center justify-center flex-shrink-0 gap-1.5 h-11 px-3.5 text-sm font-medium transition-colors border shadow-sm rounded-2xl backdrop-blur-md mv-btn-press ${
                    filtersOpen || hasActiveFilters
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500"
                      : "border-base-content/10 bg-base-100/80 text-base-content/75 hover:text-base-content hover:border-base-content/25"
                  }`}
                >
                  <SlidersHorizontalIcon className="w-4 h-4" />
                  <span className="hidden sm:inline">Filter</span>
                  {activeFilterCount > 0 && (
                    <span className="inline-flex items-center justify-center min-w-[1.2rem] h-5 px-1 text-[11px] font-bold rounded-full bg-emerald-500 text-slate-950">
                      {activeFilterCount}
                    </span>
                  )}
                </button>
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

          {/* Collapsible Filter Panel */}
          {filtersOpen && (
            <section
              id="vault-filter-panel"
              aria-label="Filter notes"
              className="p-4 space-y-4 border shadow-sm rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10 mv-slide-down"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="mr-1 text-xs font-semibold tracking-wider uppercase text-base-content/55">
                    Status
                  </span>
                  <button
                    type="button"
                    onClick={() => toggleBooleanFilter("pinned")}
                    aria-pressed={isPinnedFilter}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium transition-colors border rounded-full mv-btn-press ${
                      isPinnedFilter
                        ? "border-amber-500 bg-amber-500 text-slate-950"
                        : "border-base-content/15 bg-base-200/60 text-base-content/80 hover:border-amber-500/40 hover:text-amber-500"
                    }`}
                  >
                    <PinIcon className="w-3.5 h-3.5" />
                    Pinned
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBooleanFilter("summarized")}
                    aria-pressed={isSummarizedFilter}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium transition-colors border rounded-full mv-btn-press ${
                      isSummarizedFilter
                        ? "border-emerald-500 bg-emerald-500 text-slate-950"
                        : "border-base-content/15 bg-base-200/60 text-base-content/80 hover:border-emerald-500/40 hover:text-emerald-500"
                    }`}
                  >
                    <SparklesIcon className="w-3.5 h-3.5" />
                    Summarized
                  </button>
                  <button
                    type="button"
                    onClick={() => toggleBooleanFilter("images")}
                    aria-pressed={isImagesFilter}
                    className={`inline-flex items-center gap-1.5 h-8 px-3 text-xs font-medium transition-colors border rounded-full mv-btn-press ${
                      isImagesFilter
                        ? "border-sky-500 bg-sky-500 text-slate-950"
                        : "border-base-content/15 bg-base-200/60 text-base-content/80 hover:border-sky-500/40 hover:text-sky-500"
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    With images
                  </button>
                </div>

                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-medium transition-colors rounded-lg text-base-content/65 hover:text-base-content hover:bg-base-200"
                  >
                    <XIcon className="w-3.5 h-3.5" />
                    Clear all
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-base-content/10">
                <span className="mr-1 text-xs font-semibold tracking-wider uppercase text-base-content/55">
                  Tags
                </span>
                {availableTags.length > 0 ? (
                  availableTags.map(({ tag, count }) => {
                    const isSelected = activeTag === tag;
                    return (
                      <button
                        key={tag}
                        type="button"
                        onClick={() => handleTagClick(tag)}
                        aria-pressed={isSelected}
                        className={`inline-flex items-center gap-1.5 h-7 px-2.5 text-xs font-medium transition-colors border rounded-full mv-btn-press ${
                          isSelected
                            ? "border-emerald-500 bg-emerald-500 text-slate-950"
                            : "border-base-content/15 bg-base-200/60 text-base-content/80 hover:border-emerald-500/40 hover:text-emerald-500"
                        }`}
                      >
                        <span>#{tag}</span>
                        <span
                          className={`text-[10px] ${
                            isSelected ? "text-slate-950/75" : "text-base-content/45"
                          }`}
                        >
                          {count}
                        </span>
                      </button>
                    );
                  })
                ) : (
                  <span className="text-xs text-base-content/50">
                    No tags yet. Add tags when creating or editing a note.
                  </span>
                )}
              </div>
            </section>
          )}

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
            !hasActiveFilters &&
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
                      onTagClick={handleTagClick}
                      activeTag={activeTag}
                    />
                  ))}
                </div>
              </section>
            )}

          {!loading &&
            !isWaitingForSearch &&
            !isRateLimited &&
            (trimmedQuery || hasActiveFilters || unpinnedNotes.length > 0) && (
              <section className="space-y-3">
                {!trimmedQuery && !hasActiveFilters && pinnedNotes.length > 0 && (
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
                        onTagClick={handleTagClick}
                        activeTag={activeTag}
                      />
                    ))
                  ) : (
                    <div className="px-4 text-center border border-dashed py-14 col-span-full border-base-content/15 bg-base-100/50 rounded-2xl">
                      <p className="text-sm sm:text-base text-base-content/60">
                        {hasActiveFilters
                          ? "No notes match the selected filters."
                          : smartSearch && trimmedQuery && searchEngine === "vector"
                            ? "No close matches"
                            : "No matching thoughts found in your vault."}
                      </p>
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={clearAllFilters}
                          className="mt-3 btn btn-sm btn-outline border-emerald-500/35 text-emerald-500 hover:bg-emerald-500/10"
                        >
                          Clear filters
                        </button>
                      )}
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

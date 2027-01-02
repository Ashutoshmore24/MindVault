import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowDownIcon,
  ArrowUpDownIcon,
  ArrowUpIcon,
  CheckIcon,
  ChevronDownIcon,
  FilterIcon,
  ImageIcon,
  LoaderIcon,
  PinIcon,
  PlusIcon,
  SearchIcon,
  SparklesIcon,
  TagIcon,
  XIcon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import MobileBottomNav from "../components/MobileBottomNav";
import RateLimitedUI from "../components/RateLimitedUI";
import NoteCard from "../components/NoteCard";
import api from "../lib/axios";
import { stripMarkdown } from "../lib/utils";
import { useDocumentSeo } from "../lib/seo";

const SEARCH_DEBOUNCE_MS = 300;
const NOTES_PER_PAGE = 9;

const useColumnCount = () => {
  const getCols = () => {
    if (typeof window === "undefined") return 3;
    if (window.innerWidth >= 1024) return 3;
    if (window.innerWidth >= 640) return 2;
    return 1;
  };
  const [cols, setCols] = useState(getCols);

  useEffect(() => {
    const onResize = () => setCols(getCols());
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  return cols;
};

const estimateCardWeight = (note) => {
  const hasCover = Boolean(note.attachments?.[0]?.url || note.coverUrl);
  const textLen = Math.min(220, stripMarkdown(note.content || "").length);
  const tagWeight = Array.isArray(note.tags) && note.tags.length > 0 ? 0.35 : 0;
  const summaryWeight = note.summary || note.hasSummary ? 0.25 : 0;
  return (hasCover ? 2.2 : 1.0) + textLen / 160 + tagWeight + summaryWeight;
};

const distributeMasonry = (items, colCount) => {
  const columns = Array.from({ length: colCount }, () => []);
  const heights = Array(colCount).fill(0);

  for (const item of items) {
    let shortestIdx = 0;
    for (let i = 1; i < colCount; i += 1) {
      if (heights[i] < heights[shortestIdx] - 0.05) {
        shortestIdx = i;
      }
    }
    columns[shortestIdx].push(item);
    heights[shortestIdx] += estimateCardWeight(item);
  }
  return columns;
};

const SORT_OPTIONS = [
  { key: "created", label: "Newest", direction: "desc" },
  { key: "updated", label: "Updated", direction: "desc" },
  { key: "title", label: "Title (A–Z)", direction: "asc" },
];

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
  const statusFilterCount =
    Number(isSummarizedFilter) + Number(isPinnedFilter) + Number(isImagesFilter);
  const activeFilterCount = statusFilterCount + Number(Boolean(activeTag));
  const hasActiveFilters = activeFilterCount > 0;

  const [openMenu, setOpenMenu] = useState(null); // null | "sort" | "tags" | "filter"
  const [availableTags, setAvailableTags] = useState([]);
  const toolbarRef = useRef(null);
  const scrollContainerRef = useRef(null);
  const searchInputRef = useRef(null);
  const lastSearchKeyRef = useRef("");
  const colCount = useColumnCount();
  const isMobile = colCount === 1;

  const focusSearchInput = useCallback(() => {
    scrollContainerRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 120);
  }, []);

  useEffect(() => {
    if (searchParams.get("focus") === "search") {
      focusSearchInput();
      const next = new URLSearchParams(searchParams);
      next.delete("focus");
      setSearchParams(next, { replace: true });
    }
  }, [searchParams, setSearchParams, focusSearchInput]);

  const trimmedQuery = searchQuery.trim();
  const firstName = (user?.name || "").trim().split(/\s+/)[0];
  const currentSort = SORT_OPTIONS.find((opt) => opt.key === sortBy) || SORT_OPTIONS[0];

  useEffect(() => {
    if (!openMenu) return undefined;
    const handlePointerDown = (e) => {
      if (toolbarRef.current && !toolbarRef.current.contains(e.target)) {
        setOpenMenu(null);
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [openMenu]);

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

    fetchAvailableTags();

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

  const visibleNotes = trimmedQuery ? displayedSearchNotes : notes;
  const masonryColumns = useMemo(
    () => distributeMasonry(visibleNotes, colCount),
    [visibleNotes, colCount]
  );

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

  const clearBooleanFilter = (key) => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete(key);
    setSearchParams(next);
  };

  const clearSummarizedFilter = () => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete("filter");
    next.delete("summarized");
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
    setOpenMenu(null);
  };

  const clearTagFilter = () => {
    setLoading(true);
    const next = new URLSearchParams(searchParams);
    next.delete("tag");
    setSearchParams(next);
    setOpenMenu(null);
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
    setOpenMenu(null);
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
    setOpenMenu(null);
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

  const badgeText = loading
    ? "Syncing..."
    : trimmedQuery && !isWaitingForSearch
      ? `${rawSearchNotes.length} ${rawSearchNotes.length === 1 ? "match" : "matches"}`
      : hasActiveFilters
        ? `${pagination.total} matching`
        : `${pagination.total} ${pagination.total === 1 ? "note" : "notes"}`;

  const renderCard = (note) => (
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
  );

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <Navbar user={user} setUser={setUser} />

      <div
        ref={scrollContainerRef}
        className="flex-grow w-full overflow-y-auto no-scrollbar"
      >
        <div className="w-full max-w-6xl px-4 pt-5 pb-24 mx-auto space-y-4 sm:space-y-5 sm:px-6 sm:py-8">
          {isRateLimited && <RateLimitedUI />}

          {/* Vault Title + Count Badge */}
          <div className="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:gap-3 mv-fade-up">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl text-base-content">
              {firstName ? `${firstName}'s Vault` : "Your Vault"}
            </h1>
            <span className="inline-flex items-center px-3 py-0.5 sm:py-1 text-xs font-medium rounded-full border border-emerald-500/25 bg-emerald-500/10 text-emerald-500 sm:border-base-content/15 sm:bg-base-content/10 sm:text-base-content/80">
              {badgeText}
              {!loading && !trimmedQuery && !hasActiveFilters && pagination.pinnedCount > 0
                ? ` · ${pagination.pinnedCount} pinned`
                : ""}
            </span>
          </div>

          {/* Unified Search + Controls Toolbar */}
          <div ref={toolbarRef} className="relative z-20 space-y-2.5 mv-fade-up">
            <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center">
              {/* Search Bar with Integrated Smart AI Search Pill */}
              <div className="relative flex-1 min-w-0">
                <SearchIcon className="absolute w-4 h-4 -translate-y-1/2 pointer-events-none left-3.5 top-1/2 text-base-content/45" />
                <input
                  ref={searchInputRef}
                  type="text"
                  placeholder={
                    smartSearch
                      ? "Search by meaning..."
                      : isMobile
                        ? "Search notes..."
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
                  className="w-full h-11 pl-10 pr-24 sm:pr-44 text-base sm:text-sm transition-all border shadow-sm rounded-full sm:rounded-xl mv-vault-control text-base-content placeholder:text-base-content/45 focus:outline-none focus:ring-2 focus:ring-violet-500/45 focus:border-violet-500/50"
                />

                <div className="absolute flex items-center gap-1.5 -translate-y-1/2 right-1.5 top-1/2">
                  {searching && (
                    <LoaderIcon className="w-4 h-4 text-violet-400 animate-spin" />
                  )}
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={handleClearSearch}
                      aria-label="Clear search"
                      className="flex items-center justify-center w-6 h-6 transition-colors rounded-full text-base-content/55 hover:bg-base-content/10 hover:text-base-content"
                    >
                      <XIcon className="w-3.5 h-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handleToggleSmartSearch}
                    aria-pressed={smartSearch}
                    title="Search by meaning using Gemini Embedding 2 (falls back to Atlas Search on error)"
                    className={`inline-flex items-center gap-1.5 h-8 px-2.5 sm:px-3 text-xs font-semibold rounded-full sm:rounded-lg whitespace-nowrap mv-btn-press ${
                      smartSearch ? "mv-smart-pill-active" : "mv-smart-pill"
                    }`}
                  >
                    <SparklesIcon className={`w-3.5 h-3.5 ${smartSearch ? "text-white" : "text-emerald-400 sm:text-violet-500"}`} />
                    <span className="hidden sm:inline">Smart AI Search</span>
                    <span className="sm:hidden">Smart</span>
                  </button>
                </div>
              </div>

              {/* Control Pills Row */}
              <div className="flex flex-wrap items-center gap-2 lg:flex-nowrap">
                {/* Sort Pill Dropdown */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === "sort" ? null : "sort"))}
                    aria-expanded={openMenu === "sort"}
                    aria-haspopup="menu"
                    className="inline-flex items-center gap-1.5 h-9 sm:h-11 px-3 text-xs sm:text-sm font-medium transition-colors border shadow-sm rounded-full sm:rounded-xl mv-vault-control text-base-content/85 hover:text-base-content hover:!border-base-content/30 whitespace-nowrap mv-btn-press"
                  >
                    <ArrowUpDownIcon className="w-3.5 h-3.5 text-base-content/55" />
                    <span className="text-base-content/55">Sort:</span>
                    <span>{currentSort.key === "title" ? "Title" : currentSort.label}</span>
                    {currentSort.direction === "asc" ? (
                      <ArrowUpIcon className="w-3.5 h-3.5 text-base-content/55" />
                    ) : (
                      <ArrowDownIcon className="w-3.5 h-3.5 text-base-content/55" />
                    )}
                  </button>

                  {openMenu === "sort" && (
                    <div
                      role="menu"
                      aria-label="Sort notes"
                      className="absolute left-0 lg:left-auto lg:right-0 mt-2 w-44 p-1.5 rounded-xl border shadow-2xl mv-vault-popover mv-slide-down z-30"
                    >
                      {SORT_OPTIONS.map((opt) => {
                        const selected = sortBy === opt.key;
                        return (
                          <button
                            key={opt.key}
                            type="button"
                            role="menuitemradio"
                            aria-checked={selected}
                            onClick={() => handleSortChange(opt.key)}
                            className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-lg transition-colors ${
                              selected
                                ? "bg-violet-500/15 text-violet-400 font-medium"
                                : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                            }`}
                          >
                            <span>{opt.label}</span>
                            {selected && <CheckIcon className="w-4 h-4" />}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Tags Pill Dropdown (desktop/tablet only; combined inside Filters on mobile) */}
                <div className="relative hidden sm:block">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === "tags" ? null : "tags"))}
                    aria-expanded={openMenu === "tags"}
                    aria-haspopup="menu"
                    className={`inline-flex items-center gap-1.5 h-11 px-3 text-xs sm:text-sm font-medium transition-colors border shadow-sm rounded-xl mv-vault-control whitespace-nowrap mv-btn-press ${
                      activeTag
                        ? "!border-violet-500/50 text-violet-400"
                        : "text-base-content/85 hover:text-base-content hover:!border-base-content/30"
                    }`}
                  >
                    <TagIcon className="w-3.5 h-3.5 opacity-70" />
                    <span className="text-base-content/55">Tags:</span>
                    <span className="max-w-[96px] truncate">
                      {activeTag ? `#${activeTag}` : "All"}
                    </span>
                  </button>

                  {openMenu === "tags" && (
                    <div
                      role="menu"
                      aria-label="Filter by tag"
                      className="absolute left-0 lg:left-auto lg:right-0 mt-2 w-56 max-h-72 overflow-y-auto p-1.5 rounded-xl border shadow-2xl mv-vault-popover mv-slide-down z-30"
                    >
                      <button
                        type="button"
                        role="menuitemradio"
                        aria-checked={!activeTag}
                        onClick={clearTagFilter}
                        className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-lg transition-colors ${
                          !activeTag
                            ? "bg-violet-500/15 text-violet-400 font-medium"
                            : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                        }`}
                      >
                        <span>All tags</span>
                        {!activeTag && <CheckIcon className="w-4 h-4" />}
                      </button>

                      {availableTags.length > 0 ? (
                        <div className="pt-1 mt-1 border-t border-base-content/10 space-y-0.5">
                          {availableTags.map(({ tag, count }) => {
                            const selected = activeTag === tag;
                            return (
                              <button
                                key={tag}
                                type="button"
                                role="menuitemradio"
                                aria-checked={selected}
                                onClick={() => handleTagClick(tag)}
                                className={`flex items-center justify-between w-full px-3 py-1.5 text-sm rounded-lg transition-colors ${
                                  selected
                                    ? "bg-violet-500/15 text-violet-400 font-medium"
                                    : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                                }`}
                              >
                                <span className="truncate">#{tag}</span>
                                <span className="ml-2 text-xs text-base-content/45">{count}</span>
                              </button>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="px-3 py-2.5 text-xs text-base-content/50 border-t border-base-content/10 mt-1">
                          No tags yet.
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* Filter Pill Dropdown (combined Status + Tags on mobile) */}
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setOpenMenu((m) => (m === "filter" ? null : "filter"))}
                    aria-expanded={openMenu === "filter"}
                    aria-haspopup="menu"
                    className={`inline-flex items-center gap-1.5 h-9 sm:h-11 px-3 text-xs sm:text-sm font-medium transition-colors border shadow-sm rounded-full sm:rounded-xl mv-vault-control whitespace-nowrap mv-btn-press ${
                      (isMobile ? activeFilterCount : statusFilterCount) > 0 || openMenu === "filter"
                        ? "!border-emerald-500/45 text-emerald-500"
                        : "text-base-content/85 hover:text-base-content hover:!border-base-content/30"
                    }`}
                  >
                    <FilterIcon className="w-3.5 h-3.5 opacity-80" />
                    <span className="sm:hidden">
                      {activeFilterCount > 0 ? `Filters (${activeFilterCount})` : "Filters"}
                    </span>
                    <span className="hidden sm:inline">Filter</span>
                    {statusFilterCount > 0 && (
                      <span className="hidden sm:inline-flex items-center justify-center min-w-[1.15rem] h-[18px] px-1 text-[10px] font-bold rounded-full bg-emerald-500 text-slate-950">
                        {statusFilterCount}
                      </span>
                    )}
                  </button>

                  {openMenu === "filter" && (
                    <div
                      role="menu"
                      aria-label="Status and tag filters"
                      className="absolute right-0 mt-2 w-56 max-h-[70vh] overflow-y-auto p-1.5 rounded-xl border shadow-2xl mv-vault-popover mv-slide-down z-30 space-y-0.5"
                    >
                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={isPinnedFilter}
                        onClick={() => toggleBooleanFilter("pinned")}
                        className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-lg transition-colors ${
                          isPinnedFilter
                            ? "bg-amber-500/15 text-amber-400 font-medium"
                            : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <PinIcon className="w-3.5 h-3.5" />
                          Pinned
                        </span>
                        {isPinnedFilter && <CheckIcon className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={isSummarizedFilter}
                        onClick={() => toggleBooleanFilter("summarized")}
                        className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-lg transition-colors ${
                          isSummarizedFilter
                            ? "bg-emerald-500/15 text-emerald-400 font-medium"
                            : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <SparklesIcon className="w-3.5 h-3.5" />
                          Summarized
                        </span>
                        {isSummarizedFilter && <CheckIcon className="w-4 h-4" />}
                      </button>

                      <button
                        type="button"
                        role="menuitemcheckbox"
                        aria-checked={isImagesFilter}
                        onClick={() => toggleBooleanFilter("images")}
                        className={`flex items-center justify-between w-full px-3 py-2 text-sm rounded-lg transition-colors ${
                          isImagesFilter
                            ? "bg-sky-500/15 text-sky-400 font-medium"
                            : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                        }`}
                      >
                        <span className="inline-flex items-center gap-2">
                          <ImageIcon className="w-3.5 h-3.5" />
                          With images
                        </span>
                        {isImagesFilter && <CheckIcon className="w-4 h-4" />}
                      </button>

                      {/* Mobile-only Tags section inside combined Filters menu */}
                      <div className="pt-1.5 mt-1.5 border-t border-base-content/10 sm:hidden">
                        <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-base-content/45">
                          Tags
                        </p>
                        <button
                          type="button"
                          role="menuitemradio"
                          aria-checked={!activeTag}
                          onClick={clearTagFilter}
                          className={`flex items-center justify-between w-full px-3 py-1.5 text-sm rounded-lg transition-colors ${
                            !activeTag
                              ? "bg-violet-500/15 text-violet-400 font-medium"
                              : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                          }`}
                        >
                          <span>All tags</span>
                          {!activeTag && <CheckIcon className="w-4 h-4" />}
                        </button>
                        {availableTags.length > 0 ? (
                          <div className="mt-0.5 space-y-0.5">
                            {availableTags.map(({ tag, count }) => {
                              const selected = activeTag === tag;
                              return (
                                <button
                                  key={tag}
                                  type="button"
                                  role="menuitemradio"
                                  aria-checked={selected}
                                  onClick={() => handleTagClick(tag)}
                                  className={`flex items-center justify-between w-full px-3 py-1.5 text-sm rounded-lg transition-colors ${
                                    selected
                                      ? "bg-violet-500/15 text-violet-400 font-medium"
                                      : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content"
                                  }`}
                                >
                                  <span className="truncate">#{tag}</span>
                                  <span className="ml-2 text-xs text-base-content/45">{count}</span>
                                </button>
                              );
                            })}
                          </div>
                        ) : (
                          <p className="px-3 py-1.5 text-xs text-base-content/50">No tags yet.</p>
                        )}
                      </div>

                      {hasActiveFilters && (
                        <div className="pt-1 mt-1 border-t border-base-content/10">
                          <button
                            type="button"
                            onClick={clearAllFilters}
                            className="flex items-center justify-center w-full gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg text-base-content/65 hover:text-base-content hover:bg-base-content/10"
                          >
                            <XIcon className="w-3.5 h-3.5" />
                            Clear all filters
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Active Filter Chips / Search Engine Status (hidden when idle) */}
            {(hasActiveFilters || (trimmedQuery && !isWaitingForSearch && !isRateLimited)) && (
              <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 pt-0.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  {trimmedQuery && !isWaitingForSearch && !isRateLimited && (
                    <span className="text-xs text-base-content/60 mr-1">
                      {rawSearchNotes.length}{" "}
                      {rawSearchNotes.length === 1 ? "result" : "results"} for &ldquo;{trimmedQuery}
                      &rdquo;
                    </span>
                  )}
                  {isPinnedFilter && (
                    <button
                      type="button"
                      onClick={() => clearBooleanFilter("pinned")}
                      aria-label="Clear pinned filter"
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-amber-500/30 bg-amber-500/10 text-amber-400 hover:bg-amber-500/20"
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
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-400 hover:bg-emerald-500/20"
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
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-sky-500/30 bg-sky-500/10 text-sky-400 hover:bg-sky-500/20"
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
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-xs font-medium transition-colors border rounded-full border-violet-500/35 bg-violet-500/15 text-violet-500 hover:bg-violet-500/25"
                    >
                      <TagIcon className="w-3 h-3" />
                      #{activeTag}
                      <XIcon className="w-3 h-3 ml-0.5" />
                    </button>
                  )}
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={clearAllFilters}
                      className="px-2 py-0.5 text-xs font-medium text-base-content/55 hover:text-base-content"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                {trimmedQuery && !isWaitingForSearch && !isRateLimited && engineLabel && (
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium border ${
                      searchEngine === "vector"
                        ? "bg-violet-500/15 text-violet-500 border-violet-500/30"
                        : "bg-emerald-500/10 text-emerald-500 border-emerald-500/25"
                    }`}
                  >
                    <SparklesIcon className="w-3 h-3" />
                    {engineLabel}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Loading Skeletons */}
          {(loading || (isWaitingForSearch && !isRateLimited)) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 items-start">
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <div
                  key={i}
                  className="p-5 space-y-3 border rounded-2xl mv-vault-surface animate-pulse"
                >
                  {i === 0 && <div className="w-full h-36 mb-3 rounded-xl bg-base-content/10" />}
                  <div className="w-2/3 h-5 rounded-md bg-base-content/10" />
                  <div className="w-full h-3 rounded bg-base-content/10" />
                  <div className="w-5/6 h-3 rounded bg-base-content/10" />
                  <div className="flex gap-1.5 pt-2">
                    <div className="w-14 h-5 rounded-full bg-base-content/10" />
                    <div className="w-16 h-5 rounded-full bg-base-content/10" />
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Empty Vault State */}
          {!loading &&
            !isWaitingForSearch &&
            !isRateLimited &&
            !trimmedQuery &&
            !hasActiveFilters &&
            pagination.total === 0 && (
              <div className="flex flex-col items-center px-6 py-16 text-center border border-dashed rounded-2xl border-base-content/15 mv-vault-surface mv-scale-in">
                <div className="flex items-center justify-center w-12 h-12 mb-4 border rounded-2xl bg-violet-500/15 border-violet-500/30 mv-float">
                  <SparklesIcon className="w-5 h-5 text-violet-400" />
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

          {/* Unified Masonry / Card Grid */}
          {!loading &&
            !isWaitingForSearch &&
            !isRateLimited &&
            (trimmedQuery || hasActiveFilters || visibleNotes.length > 0) && (
              <>
                {visibleNotes.length === 0 ? (
                  <div className="px-4 text-center border border-dashed py-14 border-base-content/15 mv-vault-surface rounded-2xl">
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
                        className="mt-3 btn btn-sm btn-outline border-violet-500/40 text-violet-400 hover:bg-violet-500/10"
                      >
                        Clear filters
                      </button>
                    )}
                  </div>
                ) : (
                  <div
                    className="grid gap-4 items-start"
                    style={{ gridTemplateColumns: `repeat(${colCount}, minmax(0, 1fr))` }}
                  >
                    {masonryColumns.map((column, colIdx) => (
                      <div key={colIdx} className="flex flex-col gap-4 min-w-0 mv-stagger">
                        {column.map((note) => renderCard(note))}
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}

          {/* Load More */}
          {!loading && !isWaitingForSearch && !isRateLimited && hasMoreToLoad && (
            <div className="flex justify-center pt-2 pb-4 sm:pb-10">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="group inline-flex items-center justify-center gap-2 h-11 px-6 text-sm font-semibold transition-colors border rounded-xl mv-vault-control hover:!border-violet-500/50 hover:text-violet-400 disabled:opacity-60 mv-btn-press"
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

      <MobileBottomNav onSearchClick={focusSearchInput} />
    </div>
  );
};

export default HomePage;

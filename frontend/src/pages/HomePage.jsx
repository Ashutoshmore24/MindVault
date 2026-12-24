import { useState, useEffect } from "react";
import Navbar from "../components/Navbar";
import RateLimitedUI from "../components/RateLimitedUI";
import NoteCard from "../components/NoteCard";

import toast from "react-hot-toast";
import api from "../lib/axios";

import { LoaderIcon, SearchIcon, XIcon } from "lucide-react";

const SEARCH_DEBOUNCE_MS = 300;

const HomePage = ({ user, setUser }) => {
  const [isRateLimited, setIsRateLimited] = useState(false);
  const [notes, setNotes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState(null);
  const [searching, setSearching] = useState(false);
  const [searchEngine, setSearchEngine] = useState(null);

  const trimmedQuery = searchQuery.trim();

  useEffect(() => {
    const fetchNotes = async () => {
      try {
        const res = await api.get("/api/notes");
        setNotes(res.data);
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
      }
    };

    fetchNotes();
  }, []);

  useEffect(() => {
    if (!trimmedQuery) return undefined;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.get("/api/notes/search", {
          params: { q: trimmedQuery },
          signal: controller.signal,
        });
        setSearchResults(Array.isArray(res.data?.notes) ? res.data.notes : []);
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
          // Graceful client-side filter if search request fails temporarily
          const lower = trimmedQuery.toLowerCase();
          setSearchResults(
            notes.filter(
              (note) =>
                note.title?.toLowerCase().includes(lower) ||
                note.content?.toLowerCase().includes(lower)
            )
          );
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

  const handleClearSearch = () => {
    setSearchQuery("");
    setSearchResults(null);
    setSearchEngine(null);
    setSearching(false);
  };

  const displayedNotes = trimmedQuery ? (searchResults ?? []) : notes;
  const isWaitingForSearch = Boolean(trimmedQuery && (searching || searchResults === null));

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

      {isRateLimited && <RateLimitedUI />}

      {/* Search Bar */}
      <div className="flex-shrink-0 w-full max-w-2xl px-3 mx-auto mt-4 mb-4 sm:px-4 sm:mt-6 sm:mb-6">
        <div className="relative">
          <SearchIcon className="absolute w-4 h-4 -translate-y-1/2 pointer-events-none sm:w-5 sm:h-5 left-3.5 top-1/2 text-base-content/50" />
          <input
            type="text"
            placeholder="Search notes by title or content..."
            aria-label="Search notes"
            value={searchQuery}
            onChange={(e) => {
              const nextValue = e.target.value;
              setSearchQuery(nextValue);
              if (!nextValue.trim()) {
                setSearchResults(null);
                setSearchEngine(null);
                setSearching(false);
              }
            }}
            className="w-full py-2.5 pl-10 pr-10 text-sm transition-all border shadow-sm sm:text-base sm:py-3 rounded-xl bg-base-100/90 border-base-300 text-base-content placeholder:text-base-content/50 focus:outline-none focus:ring-2 focus:ring-warning"
          />

          <div className="absolute flex items-center gap-1 -translate-y-1/2 right-2.5 top-1/2">
            {searching && (
              <LoaderIcon className="w-4 h-4 animate-spin text-warning" />
            )}
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                aria-label="Clear search"
                className="flex items-center justify-center w-6 h-6 transition-colors rounded-full text-base-content/60 hover:bg-base-300 hover:text-base-content"
              >
                <XIcon className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {trimmedQuery && !isWaitingForSearch && !isRateLimited && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 mt-2 text-xs text-base-content/60">
            <span>
              {displayedNotes.length} {displayedNotes.length === 1 ? "result" : "results"} for &ldquo;{trimmedQuery}&rdquo;
            </span>
            {engineLabel && (
              <span className="badge badge-ghost badge-xs">{engineLabel}</span>
            )}
          </div>
        )}
      </div>

      {/* Isolated Scrollable Container Viewport */}
      <div className="flex-grow w-full pb-12 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-6xl px-3 mx-auto sm:px-6">
          {(loading || (isWaitingForSearch && !isRateLimited)) && (
            <div className="flex items-center justify-center py-20">
              <LoaderIcon className="w-10 h-10 sm:w-12 sm:h-12 text-warning animate-spin" />
            </div>
          )}

          {!loading && !isWaitingForSearch && !isRateLimited && !trimmedQuery && notes.length === 0 && (
            <div className="px-4 py-12 text-center border border-dashed rounded-xl border-base-content/20 bg-base-100/40 text-base-content/60">
              <p className="text-lg font-medium">Your vault is empty.</p>
              <p className="mt-1 text-sm">
                Start by capturing your first thought!
              </p>
            </div>
          )}

          {!loading && !isWaitingForSearch && !isRateLimited && (trimmedQuery || notes.length > 0) && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-6">
              {displayedNotes.length > 0 ? (
                displayedNotes.map((note) => (
                  <NoteCard key={note._id} note={note} setNotes={handleSetNotes} />
                ))
              ) : (
                <div className="px-4 py-12 text-center border border-dashed col-span-full border-base-content/20 bg-base-100/40 rounded-xl">
                  <p className="text-sm sm:text-base text-base-content/60">
                    No matching thoughts found in your vault.
                  </p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default HomePage;

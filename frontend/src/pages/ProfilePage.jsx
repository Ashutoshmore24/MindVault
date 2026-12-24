import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeftIcon,
  CalendarIcon,
  CameraIcon,
  FileTextIcon,
  LoaderIcon,
  LogOutIcon,
  MailIcon,
  MoonIcon,
  PlusCircleIcon,
  ShieldCheckIcon,
  SunIcon,
  UserIcon,
  ClockIcon,
  TypeIcon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import api from "../lib/axios";
import { formatDate } from "../lib/utils";

const getFirstValue = (value) => (Array.isArray(value) ? value[0] : value) || "";

const getInitials = (name) => {
  if (!name) return "U";
  const parts = name.trim().split(/\s+/).filter(Boolean);
  return parts
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
};

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export default function ProfilePage({ user, setUser }) {
  const [notes, setNotes] = useState([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState(null);
  const [failedAvatarSrc, setFailedAvatarSrc] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const fileInputRef = useRef(null);
  const navigate = useNavigate();
  const currentTheme = document.documentElement.getAttribute("data-theme") || "dark";

  const email = getFirstValue(user?.email);
  const avatar = getFirstValue(user?.avatar);
  const displayName = user?.name || "MindVault User";
  const showAvatar = Boolean(avatar && failedAvatarSrc !== avatar);

  useEffect(() => {
    const fetchNotes = async () => {
      try {
        const res = await api.get("/api/notes");
        setNotes(Array.isArray(res.data) ? res.data : []);
        setNotesError(null);
      } catch (error) {
        if (error.response?.status === 429) {
          setNotesError("Rate limit reached. Vault stats are temporarily unavailable.");
        } else {
          setNotesError("Could not load vault stats right now.");
        }
      } finally {
        setNotesLoading(false);
      }
    };

    fetchNotes();
  }, []);

  const stats = useMemo(() => {
    const totalWords = notes.reduce((sum, note) => {
      const text = `${note.title || ""} ${note.content || ""}`.trim();
      return sum + (text ? text.split(/\s+/).length : 0);
    }, 0);

    const latestTimestamp = notes.reduce((latest, note) => {
      const candidate = note.updatedAt || note.createdAt;
      if (!candidate) return latest;
      const time = new Date(candidate).getTime();
      return time > latest ? time : latest;
    }, 0);

    return {
      totalNotes: notes.length,
      totalWords,
      lastUpdated: latestTimestamp ? formatDate(new Date(latestTimestamp)) : "—",
    };
  }, [notes]);

  const recentNotes = useMemo(() => notes.slice(0, 3), [notes]);

  const memberSince = user?.createdAt ? formatDate(new Date(user.createdAt)) : null;

  const toggleTheme = () => {
    const nextTheme = currentTheme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nextTheme);
    localStorage.setItem("mindvault-theme", nextTheme);
    sessionStorage.setItem("theme-changed-toast", `Switched to ${nextTheme} mode workspace`);
    navigate(0);
  };

  const handleAvatarChange = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
      toast.error("Please select a JPEG, PNG, WebP, or GIF image.");
      return;
    }

    if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Avatar image must be 5 MB or smaller.");
      return;
    }

    const formData = new FormData();
    formData.append("avatar", file);

    setUploadingAvatar(true);
    try {
      const res = await api.put("/auth/avatar", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      setFailedAvatarSrc(null);
      setUser(res.data.user);
      toast.success("Profile picture updated!");
    } catch (error) {
      const message =
        error.response?.data?.message || "Failed to update profile picture.";
      toast.error(message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.get("/auth/logout");
      sessionStorage.removeItem("logged-in-toast");
      setUser(null);
      toast.success("Logged out securely");
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
      toast.error("Failed to log out cleanly");
    }
  };

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <Navbar user={user} setUser={setUser} />

      <main className="flex-grow w-full pb-12 overflow-y-auto no-scrollbar">
        <div className="w-full max-w-4xl px-3 py-5 mx-auto space-y-5 sm:px-4 sm:py-8 sm:space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link to="/" className="gap-2 btn btn-ghost btn-sm md:btn-md">
              <ArrowLeftIcon className="w-4 h-4" />
              Back to Notes
            </Link>
            <Link to="/create" className="gap-2 btn btn-warning btn-sm md:btn-md">
              <PlusCircleIcon className="w-4 h-4" />
              New Note
            </Link>
          </div>

          {/* Profile Identity Card */}
          <section className="border shadow-lg card bg-base-100/95 border-base-300">
            <div className="card-body">
              <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
                <div className="relative group">
                  <div className="avatar">
                    {showAvatar ? (
                      <div className="w-24 h-24 rounded-full ring ring-primary ring-offset-base-100 ring-offset-2">
                        <img
                          src={avatar}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedAvatarSrc(avatar)}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-center w-24 h-24 text-2xl font-bold rounded-full bg-primary/20 text-primary ring ring-primary ring-offset-base-100 ring-offset-2">
                        {getInitials(displayName)}
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif"
                    className="hidden"
                    onChange={handleAvatarChange}
                  />

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploadingAvatar}
                    aria-label="Change profile picture"
                    title="Change profile picture"
                    className="absolute bottom-0 right-0 btn btn-circle btn-xs md:btn-sm btn-primary shadow-md"
                  >
                    {uploadingAvatar ? (
                      <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <CameraIcon className="w-3.5 h-3.5" />
                    )}
                  </button>
                </div>

                <div className="flex-1 space-y-3 text-center sm:text-left">
                  <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap">
                    <h1 className="text-2xl font-bold tracking-tight md:text-3xl text-base-content">
                      {displayName}
                    </h1>
                    <span className="gap-1 badge badge-success badge-outline">
                      <ShieldCheckIcon className="w-3.5 h-3.5" />
                      Google OAuth
                    </span>
                  </div>

                  <div className="flex flex-col gap-2 text-sm text-base-content/75">
                    <div className="flex items-center justify-center gap-2 sm:justify-start">
                      <MailIcon className="w-4 h-4 text-primary" />
                      <span>{email || "No email provided"}</span>
                    </div>

                    {user?.id && (
                      <div className="flex items-center justify-center gap-2 sm:justify-start">
                        <UserIcon className="w-4 h-4 text-primary" />
                        <span className="font-mono text-xs break-all text-base-content/60">
                          ID: {user.id}
                        </span>
                      </div>
                    )}

                    {memberSince && (
                      <div className="flex items-center justify-center gap-2 sm:justify-start">
                        <CalendarIcon className="w-4 h-4 text-primary" />
                        <span>Member since {memberSince}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </section>

          {/* Vault Stats */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-base-content">Vault Overview</h2>

            {notesLoading ? (
              <div className="flex items-center justify-center py-10 border rounded-box bg-base-100/90 border-base-300">
                <LoaderIcon className="w-6 h-6 animate-spin text-primary" />
              </div>
            ) : notesError ? (
              <div className="alert bg-base-100/90 border border-warning/40 text-base-content">
                <span className="text-sm">{notesError}</span>
              </div>
            ) : (
              <div className="w-full border shadow stats stats-vertical md:stats-horizontal bg-base-100/95 border-base-300">
                <div className="stat">
                  <div className="stat-figure text-primary">
                    <FileTextIcon className="w-6 h-6" />
                  </div>
                  <div className="stat-title">Total Notes</div>
                  <div className="stat-value text-primary">{stats.totalNotes}</div>
                  <div className="stat-desc">Saved in your vault</div>
                </div>

                <div className="stat">
                  <div className="stat-figure text-warning">
                    <TypeIcon className="w-6 h-6" />
                  </div>
                  <div className="stat-title">Total Words</div>
                  <div className="stat-value text-warning">{stats.totalWords}</div>
                  <div className="stat-desc">Across titles and content</div>
                </div>

                <div className="stat">
                  <div className="stat-figure text-accent">
                    <ClockIcon className="w-6 h-6" />
                  </div>
                  <div className="stat-title">Last Activity</div>
                  <div className="text-xl stat-value md:text-2xl text-base-content">
                    {stats.lastUpdated}
                  </div>
                  <div className="stat-desc">Most recent note update</div>
                </div>
              </div>
            )}
          </section>

          {/* Recent Notes */}
          {!notesLoading && !notesError && (
            <section className="border shadow card bg-base-100/95 border-base-300">
              <div className="card-body">
                <div className="flex items-center justify-between">
                  <h2 className="text-lg card-title">Recent Notes</h2>
                  <Link to="/" className="text-sm link link-primary">
                    View all
                  </Link>
                </div>

                {recentNotes.length === 0 ? (
                  <div className="py-6 text-center text-base-content/60">
                    <p className="text-sm">No notes yet. Create your first note to see it here.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-base-300">
                    {recentNotes.map((note) => (
                      <Link
                        key={note._id}
                        to={`/notes/${note._id}`}
                        className="flex items-center justify-between gap-4 py-3 transition-colors hover:text-primary"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">{note.title || "Untitled Note"}</p>
                          <p className="text-xs truncate text-base-content/60">
                            {note.content || "No content"}
                          </p>
                        </div>
                        <span className="flex-shrink-0 text-xs text-base-content/50">
                          {note.updatedAt || note.createdAt
                            ? formatDate(new Date(note.updatedAt || note.createdAt))
                            : ""}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Preferences & Session */}
          <section className="border shadow card bg-base-100/95 border-base-300">
            <div className="space-y-4 card-body">
              <h2 className="text-lg card-title">Preferences &amp; Session</h2>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-base-content">Workspace Theme</p>
                  <p className="text-sm text-base-content/60">
                    Currently using {currentTheme} mode
                  </p>
                </div>
                <button
                  type="button"
                  onClick={toggleTheme}
                  className="gap-2 btn btn-outline btn-sm md:btn-md"
                >
                  {currentTheme === "light" ? (
                    <>
                      <MoonIcon className="w-4 h-4" />
                      Switch to Dark Mode
                    </>
                  ) : (
                    <>
                      <SunIcon className="w-4 h-4 text-warning" />
                      Switch to Light Mode
                    </>
                  )}
                </button>
              </div>

              <div className="my-0 divider" />

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="font-medium text-base-content">Sign Out</p>
                  <p className="text-sm text-base-content/60">
                    End your current MindVault session on this browser
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="gap-2 btn btn-error btn-outline btn-sm md:btn-md"
                >
                  <LogOutIcon className="w-4 h-4" />
                  Logout
                </button>
              </div>
            </div>
          </section>
        </div>
      </main>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangleIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BadgeCheckIcon,
  CalendarIcon,
  CameraIcon,
  ChevronDownIcon,
  DownloadIcon,
  FileTextIcon,
  KeyRoundIcon,
  LoaderIcon,
  LogOutIcon,
  MailIcon,
  MessageSquareIcon,
  MoonIcon,
  PencilIcon,
  SaveIcon,
  SettingsIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react";
import Navbar from "../components/Navbar";
import api from "../lib/axios";
import { clearUserDrafts } from "../lib/drafts";
import { useTheme } from "../lib/themeContext";
import { formatDate, stripMarkdown } from "../lib/utils";
import { useDocumentSeo } from "../lib/seo";
import { SITE_INFO } from "../data/privacyContent";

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

const PROVIDER_LABELS = {
  google: "Google",
  github: "GitHub",
  local: "Email & Password",
};

export default function ProfilePage({ user, setUser }) {
  useDocumentSeo({
    title: "Profile & Settings — MindVault",
    description: "Manage your MindVault profile, security, and privacy settings.",
    robots: "noindex, nofollow",
  });
  const [notes, setNotes] = useState([]);
  const [archivedCount, setArchivedCount] = useState(0);
  const [trashCount, setTrashCount] = useState(0);
  const [notesLoading, setNotesLoading] = useState(true);
  const [notesError, setNotesError] = useState(null);
  const [failedAvatarSrc, setFailedAvatarSrc] = useState(null);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  // UI toggles
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showAdditionalSettings, setShowAdditionalSettings] = useState(false);

  // Edit profile / privacy state
  const [displayNameInput, setDisplayNameInput] = useState(user?.name || "");
  const [savingName, setSavingName] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [exportingData, setExportingData] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  const { theme, toggleTheme } = useTheme();
  const fileInputRef = useRef(null);
  const navigate = useNavigate();

  const email = getFirstValue(user?.email);
  const avatar = getFirstValue(user?.avatar);
  const displayName = user?.name || "MindVault User";
  const showAvatar = Boolean(avatar && failedAvatarSrc !== avatar);
  const connectedProviders = Array.isArray(user?.providers) ? user.providers : [];
  const hasPassword = Boolean(user?.hasPassword);

  useEffect(() => {
    const fetchVaultData = async () => {
      try {
        const [activeRes, archivedRes, trashRes] = await Promise.all([
          api.get("/api/notes"),
          api.get("/api/notes/archived"),
          api.get("/api/notes/trash"),
        ]);
        setNotes(Array.isArray(activeRes.data) ? activeRes.data : []);
        setArchivedCount(Array.isArray(archivedRes.data) ? archivedRes.data.length : 0);
        setTrashCount(Array.isArray(trashRes.data) ? trashRes.data.length : 0);
        setNotesError(null);
      } catch (error) {
        if (error.response?.status === 429) {
          setNotesError("Rate limit reached. Vault overview is temporarily unavailable.");
        } else {
          setNotesError("Could not load vault overview right now.");
        }
      } finally {
        setNotesLoading(false);
      }
    };

    fetchVaultData();
  }, []);

  const overview = useMemo(() => {
    const totalCreated = notes.length + archivedCount + trashCount;
    const summarizedCount = notes.filter((note) => Boolean(note.summary)).length;
    const lastModifiedNote = notes.reduce((latest, note) => {
      if (!latest) return note;
      const latestTime = new Date(latest.updatedAt || latest.createdAt || 0).getTime();
      const noteTime = new Date(note.updatedAt || note.createdAt || 0).getTime();
      return noteTime > latestTime ? note : latest;
    }, null);

    return {
      totalCreated,
      summarizedCount,
      lastModifiedNote,
    };
  }, [notes, archivedCount, trashCount]);

  const memberSince = user?.createdAt ? formatDate(new Date(user.createdAt)) : null;

  const handleToggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    toggleTheme();
    toast.success(`Switched to ${nextTheme} mode`, { id: "theme-switch" });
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
      toast.error(error.response?.data?.message || "Failed to update profile picture.");
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleSaveName = async (e) => {
    e.preventDefault();
    const trimmed = displayNameInput.trim();
    if (trimmed.length < 2 || trimmed.length > 60) {
      toast.error("Display name must be between 2 and 60 characters.");
      return;
    }

    setSavingName(true);
    try {
      const res = await api.put("/auth/profile", { name: trimmed });
      setUser(res.data.user);
      setDisplayNameInput(res.data.user.name);
      toast.success("Display name updated!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update display name.");
    } finally {
      setSavingName(false);
    }
  };

  const handleSavePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters long.");
      return;
    }

    setSavingPassword(true);
    try {
      const payload = hasPassword ? { currentPassword, newPassword } : { newPassword };
      const res = await api.put("/auth/password", payload);
      setUser(res.data.user);
      setCurrentPassword("");
      setNewPassword("");
      toast.success(hasPassword ? "Password updated!" : "Password sign-in enabled!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to update password.");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleExportData = async () => {
    setExportingData(true);
    try {
      const res = await api.get("/auth/export", { responseType: "blob" });
      const blob = new Blob([res.data], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "mindvault-export.json";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(url);
      toast.success("Vault export downloaded!");
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to export account data.");
    } finally {
      setExportingData(false);
    }
  };

  const handleDeleteAccount = async (e) => {
    e.preventDefault();
    if (deleteConfirmText.trim() !== "DELETE") {
      toast.error("Please type DELETE to confirm.");
      return;
    }

    setDeletingAccount(true);
    try {
      const res = await api.delete("/auth/account", {
        data: {
          confirm: deleteConfirmText.trim(),
          password: deletePassword,
        },
      });
      clearUserDrafts(user?.id || user?._id);
      sessionStorage.removeItem("logged-in-toast");
      setUser(null);
      toast.success("Account scheduled for permanent deletion in 5 days.", { duration: 5000 });
      const query = res.data?.deleteAfter
        ? `?deletionScheduled=${encodeURIComponent(res.data.deleteAfter)}`
        : "";
      navigate(`/login${query}`);
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to schedule account deletion.");
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleLogout = async () => {
    try {
      await api.get("/auth/logout");
      clearUserDrafts(user?.id || user?._id);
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
        <div className="w-full max-w-4xl px-3 py-5 mx-auto space-y-5 sm:px-6 sm:py-8 sm:space-y-6">
          {/* Top Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link to="/" className="gap-2 btn btn-ghost btn-sm md:btn-md">
              <ArrowLeftIcon className="w-4 h-4" />
              Back to Notes
            </Link>
            <div className="flex flex-wrap items-center gap-2">
              <Link
                to="/archive"
                className="inline-flex items-center gap-2 h-9 px-3.5 text-sm font-medium transition-colors border rounded-xl border-base-content/15 bg-base-100/75 hover:bg-base-200 text-base-content"
              >
                <ArchiveIcon className="w-4 h-4 text-indigo-400" />
                Archive
                {archivedCount > 0 && (
                  <span className="px-1.5 py-0.5 text-xs font-semibold rounded-full bg-indigo-500/15 text-indigo-400">
                    {archivedCount}
                  </span>
                )}
              </Link>
              <Link
                to="/trash"
                className="inline-flex items-center gap-2 h-9 px-3.5 text-sm font-medium transition-colors border rounded-xl border-base-content/15 bg-base-100/75 hover:bg-base-200 text-base-content"
              >
                <Trash2Icon className="w-4 h-4 text-error" />
                Recycle Bin
                {trashCount > 0 && (
                  <span className="px-1.5 py-0.5 text-xs font-semibold rounded-full bg-error/15 text-error">
                    {trashCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* Profile Identity Card */}
          <section className="border shadow-sm card rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10">
            <div className="p-5 sm:p-7 card-body">
              <div className="flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                <div className="relative">
                  <div className="avatar">
                    {showAvatar ? (
                      <div className="w-24 h-24 rounded-full ring-2 ring-emerald-500/50 ring-offset-base-100 ring-offset-2">
                        <img
                          src={avatar}
                          alt={displayName}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedAvatarSrc(avatar)}
                        />
                      </div>
                    ) : (
                      <div className="flex items-center justify-center w-24 h-24 text-2xl font-bold rounded-full bg-emerald-500/15 text-emerald-500 ring-2 ring-emerald-500/50 ring-offset-base-100 ring-offset-2">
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
                    className="absolute bottom-0 right-0 flex items-center justify-center w-8 h-8 transition-colors rounded-full shadow-md bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-60"
                  >
                    {uploadingAvatar ? (
                      <LoaderIcon className="w-4 h-4 animate-spin" />
                    ) : (
                      <CameraIcon className="w-4 h-4" />
                    )}
                  </button>
                </div>

                <div className="flex-1 min-w-0 space-y-3 text-center sm:text-left">
                  <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap sm:justify-between">
                    <div className="flex flex-col items-center gap-2 sm:flex-row sm:flex-wrap">
                      <h1 className="text-2xl font-bold tracking-tight md:text-3xl text-base-content">
                        {displayName}
                      </h1>
                      {connectedProviders.map((provider) => (
                        <span
                          key={provider}
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-medium border rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                        >
                          <ShieldCheckIcon className="w-3.5 h-3.5" />
                          {PROVIDER_LABELS[provider] || provider}
                        </span>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setDisplayNameInput(user?.name || "");
                        setIsEditingProfile((prev) => !prev);
                      }}
                      className="inline-flex items-center gap-1.5 h-9 px-3.5 text-sm font-medium transition-colors border rounded-xl border-base-content/15 bg-base-200/60 hover:bg-base-200 text-base-content"
                    >
                      {isEditingProfile ? (
                        <>
                          <XIcon className="w-4 h-4" />
                          Close
                        </>
                      ) : (
                        <>
                          <PencilIcon className="w-4 h-4" />
                          Edit Profile
                        </>
                      )}
                    </button>
                  </div>

                  <div className="flex flex-col gap-2 text-sm text-base-content/70">
                    <div className="flex flex-wrap items-center justify-center gap-2 sm:justify-start">
                      <MailIcon className="w-4 h-4 text-emerald-500" />
                      <span className="truncate">{email || "No email provided"}</span>
                      {user?.isEmailVerified && email && (
                        <span
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded-full border-emerald-500/30 bg-emerald-500/10 text-emerald-500"
                          title="Email address verified"
                        >
                          <BadgeCheckIcon className="w-3.5 h-3.5" />
                          Verified
                        </span>
                      )}
                    </div>

                    {user?.id && (
                      <div className="flex items-center justify-center gap-2 sm:justify-start">
                        <UserIcon className="w-4 h-4 text-emerald-500" />
                        <span className="font-mono text-xs break-all text-base-content/55">
                          ID: {user.id}
                        </span>
                      </div>
                    )}

                    {memberSince && (
                      <div className="flex items-center justify-center gap-2 sm:justify-start">
                        <CalendarIcon className="w-4 h-4 text-emerald-500" />
                        <span>Member since {memberSince}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Collapsible Edit Profile Form */}
              {isEditingProfile && (
                <div className="pt-5 mt-5 space-y-5 border-t border-base-content/10 mv-slide-down">
                  <form onSubmit={handleSaveName} className="space-y-2">
                    <label className="text-sm font-medium text-base-content">Display Name</label>
                    <div className="flex flex-col gap-2 sm:flex-row">
                      <input
                        type="text"
                        value={displayNameInput}
                        onChange={(e) => setDisplayNameInput(e.target.value)}
                        placeholder="Your display name"
                        className="flex-1 input input-bordered input-sm md:input-md"
                      />
                      <button
                        type="submit"
                        disabled={savingName}
                        className="gap-1.5 h-9 md:h-11 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center transition-colors disabled:opacity-60"
                      >
                        {savingName ? (
                          <LoaderIcon className="w-4 h-4 animate-spin" />
                        ) : (
                          <SaveIcon className="w-4 h-4" />
                        )}
                        Save Name
                      </button>
                    </div>
                  </form>

                  <div className="my-0 divider" />

                  <form onSubmit={handleSavePassword} className="space-y-3">
                    <div className="flex items-center gap-2">
                      <KeyRoundIcon className="w-4 h-4 text-emerald-500" />
                      <p className="text-sm font-medium text-base-content">
                        {hasPassword ? "Change Password" : "Set Account Password"}
                      </p>
                    </div>
                    {!hasPassword && (
                      <p className="text-xs text-base-content/60">
                        Add a password so you can also sign in using your email address.
                      </p>
                    )}
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {hasPassword && (
                        <input
                          type="password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Current password"
                          autoComplete="current-password"
                          className="input input-bordered input-sm md:input-md"
                          required
                        />
                      )}
                      <input
                        type="password"
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="New password (min 8 chars)"
                        autoComplete="new-password"
                        className="input input-bordered input-sm md:input-md"
                        required
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="gap-1.5 btn btn-outline btn-sm md:btn-md"
                    >
                      {savingPassword ? (
                        <LoaderIcon className="w-4 h-4 animate-spin" />
                      ) : (
                        <KeyRoundIcon className="w-4 h-4" />
                      )}
                      {hasPassword ? "Update Password" : "Set Password"}
                    </button>
                  </form>
                </div>
              )}
            </div>
          </section>

          {/* Vault Overview — strictly 3 focused items */}
          <section className="space-y-3">
            <h2 className="text-lg font-semibold text-base-content">Vault Overview</h2>

            {notesLoading ? (
              <div className="flex items-center justify-center py-10 border rounded-2xl bg-base-100/80 border-base-content/10">
                <LoaderIcon className="w-6 h-6 text-emerald-500 animate-spin" />
              </div>
            ) : notesError ? (
              <div className="border alert bg-base-100/80 border-warning/40 text-base-content rounded-2xl">
                <span className="text-sm">{notesError}</span>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3 mv-stagger">
                {/* 1. Total Notes Created */}
                <div className="p-5 border shadow-sm rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10 mv-card-hover">
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-medium text-base-content/65">
                      Total Notes Created
                    </span>
                    <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500">
                      <FileTextIcon className="w-4 h-4" />
                    </span>
                  </div>
                  <p className="mt-3 text-3xl font-extrabold tracking-tight text-base-content">
                    {overview.totalCreated}
                  </p>
                  <p className="mt-1 text-xs text-base-content/55">
                    {archivedCount > 0 || trashCount > 0
                      ? [
                          `${notes.length} active`,
                          archivedCount > 0 ? `${archivedCount} archived` : null,
                          trashCount > 0 ? `${trashCount} in Bin` : null,
                        ]
                          .filter(Boolean)
                          .join(" · ")
                      : "All notes active in your vault"}
                  </p>
                </div>

                {/* 2. View Summarized Notes */}
                <Link
                  to="/?filter=summarized"
                  className="flex flex-col justify-between p-5 border shadow-sm group rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10 hover:border-emerald-500/40 mv-card-hover"
                >
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-medium text-base-content/65">
                        Summarized Notes
                      </span>
                      <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-500">
                        <SparklesIcon className="w-4 h-4" />
                      </span>
                    </div>
                    <p className="mt-3 text-3xl font-extrabold tracking-tight text-base-content">
                      {overview.summarizedCount}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1 mt-3 text-xs font-semibold text-emerald-500 group-hover:underline">
                    View Summarized Notes
                    <ArrowRightIcon className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                  </span>
                </Link>

                {/* 3. Last Modified Note */}
                {overview.lastModifiedNote ? (
                  <Link
                    to={`/notes/${overview.lastModifiedNote._id}`}
                    className="flex flex-col justify-between min-w-0 p-5 border shadow-sm group rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10 hover:border-emerald-500/40 mv-card-hover"
                  >
                    <div className="min-w-0">
                      <span className="text-xs font-semibold tracking-wider uppercase text-base-content/50">
                        Last Modified Note
                      </span>
                      <p className="mt-2 text-base font-semibold truncate text-base-content group-hover:text-emerald-500">
                        {overview.lastModifiedNote.title || "Untitled Note"}
                      </p>
                      <p className="mt-1 text-xs leading-relaxed break-words text-base-content/60 line-clamp-2">
                        {stripMarkdown(overview.lastModifiedNote.content) || "No description available."}
                      </p>
                    </div>
                    <span className="mt-3 text-[11px] font-medium text-base-content/45">
                      Updated{" "}
                      {formatDate(
                        new Date(
                          overview.lastModifiedNote.updatedAt ||
                            overview.lastModifiedNote.createdAt
                        )
                      )}
                    </span>
                  </Link>
                ) : (
                  <div className="flex flex-col justify-between p-5 border border-dashed rounded-2xl bg-base-100/50 border-base-content/15">
                    <div>
                      <span className="text-xs font-semibold tracking-wider uppercase text-base-content/50">
                        Last Modified Note
                      </span>
                      <p className="mt-2 text-sm text-base-content/60">
                        No notes created yet.
                      </p>
                    </div>
                    <Link
                      to="/create"
                      className="inline-flex items-center gap-1 mt-3 text-xs font-semibold text-emerald-500 hover:underline"
                    >
                      Create your first note
                      <ArrowRightIcon className="w-3.5 h-3.5" />
                    </Link>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Collapsible Additional Settings Accordion */}
          <section className="overflow-hidden border shadow-sm card rounded-2xl bg-base-100/80 backdrop-blur-md border-base-content/10">
            <button
              type="button"
              onClick={() => setShowAdditionalSettings((prev) => !prev)}
              aria-expanded={showAdditionalSettings}
              className="flex items-center justify-between w-full px-5 py-4 text-left transition-colors sm:px-6 hover:bg-base-200/50"
            >
              <span className="flex items-center gap-2.5 text-base font-semibold text-base-content">
                <SettingsIcon className="w-4 h-4 text-emerald-500" />
                Additional Settings
              </span>
              <ChevronDownIcon
                className={`w-4 h-4 text-base-content/60 transition-transform duration-200 ${
                  showAdditionalSettings ? "rotate-180" : ""
                }`}
              />
            </button>

            {showAdditionalSettings && (
              <div className="px-5 pb-6 space-y-5 border-t sm:px-6 pt-5 border-base-content/10 mv-slide-down">
                {/* Preferences & Session */}
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold tracking-wider uppercase text-base-content/55">
                    Preferences &amp; Session
                  </h3>

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-base-content">Workspace Theme</p>
                      <p className="text-sm text-base-content/60">
                        Currently using {theme} mode (switches instantly)
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleToggleTheme}
                      className="gap-2 btn btn-outline btn-sm md:btn-md"
                    >
                      {theme === "light" ? (
                        <>
                          <MoonIcon className="w-4 h-4" />
                          Switch to Dark Mode
                        </>
                      ) : (
                        <>
                          <SunIcon className="w-4 h-4 text-amber-400" />
                          Switch to Light Mode
                        </>
                      )}
                    </button>
                  </div>

                  <div className="my-0 divider" />

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-base-content">Export Your Data</p>
                      <p className="text-sm text-base-content/60">
                        Download your profile and all notes (including Recycle Bin) as JSON
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleExportData}
                      disabled={exportingData}
                      className="gap-2 btn btn-outline btn-sm md:btn-md"
                    >
                      {exportingData ? (
                        <LoaderIcon className="w-4 h-4 animate-spin" />
                      ) : (
                        <DownloadIcon className="w-4 h-4" />
                      )}
                      Export JSON
                    </button>
                  </div>

                  <div className="my-0 divider" />

                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <p className="font-medium text-base-content">Send Feedback</p>
                      <p className="text-sm text-base-content/60">
                        Share bugs, ideas, or suggestions via Google Forms
                      </p>
                    </div>
                    <a
                      href={SITE_INFO.feedbackUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="gap-2 btn btn-outline btn-sm md:btn-md"
                    >
                      <MessageSquareIcon className="w-4 h-4" />
                      Feedback
                    </a>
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
                      className="gap-2 btn btn-outline btn-error btn-sm md:btn-md"
                    >
                      <LogOutIcon className="w-4 h-4" />
                      Logout
                    </button>
                  </div>
                </div>

                <div className="my-0 divider" />

                {/* Delete Account (5-day grace period) */}
                <div className="p-4 space-y-4 border rounded-2xl border-error/30 bg-error/5">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                      <h3 className="flex items-center gap-2 text-base font-semibold text-error">
                        <AlertTriangleIcon className="w-4 h-4" />
                        Delete Account Permanently
                      </h3>
                      <p className="mt-1 text-sm text-base-content/70">
                        Your account is scheduled for permanent deletion in{" "}
                        <strong>5 days</strong>. Sign back in within 5 days to cancel.
                      </p>
                    </div>
                    {!showDeleteConfirm && (
                      <button
                        type="button"
                        onClick={() => setShowDeleteConfirm(true)}
                        className="gap-2 btn btn-error btn-sm md:btn-md flex-shrink-0"
                      >
                        <Trash2Icon className="w-4 h-4" />
                        Delete Account Permanently
                      </button>
                    )}
                  </div>

                  {showDeleteConfirm && (
                    <form onSubmit={handleDeleteAccount} className="pt-3 space-y-3 border-t border-error/20 mv-slide-down">
                      <p className="text-sm text-base-content/85">
                        You will be logged out immediately, and your account plus all notes,
                        images, and search entries will be permanently deleted in{" "}
                        <strong>5 days</strong> unless you sign back in. Type{" "}
                        <span className="font-mono font-bold">DELETE</span> to confirm.
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={deleteConfirmText}
                          onChange={(e) => setDeleteConfirmText(e.target.value)}
                          placeholder="Type DELETE"
                          className="input input-bordered input-sm md:input-md"
                          required
                        />
                        {hasPassword && (
                          <input
                            type="password"
                            value={deletePassword}
                            onChange={(e) => setDeletePassword(e.target.value)}
                            placeholder="Confirm with password"
                            className="input input-bordered input-sm md:input-md"
                            required
                          />
                        )}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="submit"
                          disabled={deletingAccount || deleteConfirmText.trim() !== "DELETE"}
                          className="gap-1.5 btn btn-error btn-sm md:btn-md"
                        >
                          {deletingAccount ? (
                            <LoaderIcon className="w-4 h-4 animate-spin" />
                          ) : (
                            <Trash2Icon className="w-4 h-4" />
                          )}
                          Schedule Deletion (5 Days)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowDeleteConfirm(false);
                            setDeleteConfirmText("");
                            setDeletePassword("");
                          }}
                          className="btn btn-ghost btn-sm md:btn-md"
                        >
                          Cancel
                        </button>
                      </div>
                    </form>
                  )}
                </div>
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertTriangleIcon,
  ArchiveIcon,
  ArrowLeftIcon,
  BadgeCheckIcon,
  CalendarIcon,
  CameraIcon,
  CheckIcon,
  ChevronRightIcon,
  ClockIcon,
  CopyIcon,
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
import MobileBottomNav from "../components/MobileBottomNav";
import api from "../lib/axios";
import { clearUserDrafts } from "../lib/drafts";
import { useTheme } from "../lib/themeContext";
import { formatDate } from "../lib/utils";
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
  google: "Google Connected",
  github: "GitHub Connected",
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
  const [copiedId, setCopiedId] = useState(false);

  // UI toggles
  const [isEditingProfile, setIsEditingProfile] = useState(false);
  const [showAccountDanger, setShowAccountDanger] = useState(false);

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
  const dangerSectionRef = useRef(null);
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

  const handleCopyId = async () => {
    if (!user?.id) return;
    try {
      await navigator.clipboard.writeText(user.id);
      setCopiedId(true);
      toast.success("Account ID copied", { id: "copy-id" });
      setTimeout(() => setCopiedId(false), 1800);
    } catch {
      toast.error("Could not copy ID");
    }
  };

  const handleOpenSettings = () => {
    setShowAccountDanger(true);
    setTimeout(() => {
      dangerSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 80);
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

  const activeBreakdown =
    archivedCount > 0 || trashCount > 0
      ? [
          `${notes.length} active`,
          archivedCount > 0 ? `${archivedCount} archived` : null,
          trashCount > 0 ? `${trashCount} in Bin` : null,
        ]
          .filter(Boolean)
          .join(" · ")
      : "All active";

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <Navbar user={user} setUser={setUser} />

      <main className="flex-grow w-full overflow-y-auto no-scrollbar">
        <div className="w-full max-w-3xl px-4 pt-5 pb-24 mx-auto space-y-6 sm:px-6 sm:py-8 sm:pb-12">
          {/* Desktop Top Bar */}
          <div className="items-center justify-between hidden gap-2 sm:flex">
            <Link to="/" className="gap-2 btn btn-ghost btn-sm">
              <ArrowLeftIcon className="w-4 h-4" />
              Back to Notes
            </Link>
            <div className="flex items-center gap-2">
              <Link
                to="/archive"
                className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium transition-colors border rounded-xl mv-vault-control text-base-content hover:!border-base-content/30"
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
                className="inline-flex items-center gap-1.5 h-9 px-3 text-sm font-medium transition-colors border rounded-xl mv-vault-control text-base-content hover:!border-base-content/30"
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

          {/* Centered Profile Identity Hero Card */}
          <section className="p-6 border shadow-sm sm:p-8 rounded-3xl mv-profile-hero mv-fade-up">
            <div className="flex flex-col items-center text-center">
              {/* Avatar with Emerald Glow Ring + Camera Button */}
              <div className="relative">
                <div className="w-24 h-24 overflow-hidden rounded-full sm:w-28 sm:h-28 ring-2 ring-emerald-400 shadow-[0_0_26px_rgba(16,185,129,0.28)] bg-emerald-500/15 flex items-center justify-center">
                  {showAvatar ? (
                    <img
                      src={avatar}
                      alt={displayName}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedAvatarSrc(avatar)}
                      className="object-cover w-full h-full"
                    />
                  ) : (
                    <span className="text-3xl font-extrabold text-emerald-400">
                      {getInitials(displayName)}
                    </span>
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
                  className="absolute flex items-center justify-center transition-transform rounded-full shadow-md bottom-0.5 right-0.5 w-9 h-9 bg-emerald-400 hover:bg-emerald-300 text-slate-950 disabled:opacity-60 mv-btn-press"
                >
                  {uploadingAvatar ? (
                    <LoaderIcon className="w-4 h-4 animate-spin" />
                  ) : (
                    <CameraIcon className="w-4 h-4" />
                  )}
                </button>
              </div>

              {/* Name & Provider Pills */}
              <h1 className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl text-base-content">
                {displayName}
              </h1>

              {connectedProviders.length > 0 && (
                <div className="flex flex-wrap items-center justify-center gap-1.5 mt-2">
                  {connectedProviders.map((provider) => (
                    <span
                      key={provider}
                      className="inline-flex items-center gap-1.5 px-3 py-0.5 text-xs font-medium border rounded-full border-emerald-500/35 bg-emerald-500/10 text-emerald-500"
                    >
                      <ShieldCheckIcon className="w-3.5 h-3.5" />
                      {PROVIDER_LABELS[provider] || provider}
                    </span>
                  ))}
                </div>
              )}

              {/* Edit Profile + Settings Gear Row */}
              <div className="flex items-center justify-center gap-2 mt-4">
                <button
                  type="button"
                  onClick={() => {
                    setDisplayNameInput(user?.name || "");
                    setIsEditingProfile((prev) => !prev);
                  }}
                  className="inline-flex items-center gap-2 h-10 px-4 text-sm font-medium transition-colors border rounded-xl mv-vault-control text-base-content hover:!border-base-content/30 mv-btn-press"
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

                <button
                  type="button"
                  onClick={handleOpenSettings}
                  aria-label="Account and deletion settings"
                  title="Account & Deletion Settings"
                  className="flex items-center justify-center w-10 h-10 transition-colors border rounded-xl mv-vault-control text-base-content/80 hover:text-base-content hover:!border-base-content/30 mv-btn-press"
                >
                  <SettingsIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Account Metadata List */}
              <div className="w-full max-w-md pt-5 mt-5 space-y-2.5 text-left text-sm border-t border-base-content/10 text-base-content/75">
                <div className="flex flex-wrap items-center gap-2">
                  <MailIcon className="flex-shrink-0 w-4 h-4 text-emerald-400" />
                  <span className="truncate">{email || "No email provided"}</span>
                  {user?.isEmailVerified && email && (
                    <span
                      className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold border rounded-full border-emerald-500/35 bg-emerald-500/10 text-emerald-500"
                      title="Email address verified"
                    >
                      <BadgeCheckIcon className="w-3.5 h-3.5" />
                      Verified
                    </span>
                  )}
                </div>

                {user?.id && (
                  <div className="flex items-center gap-2 min-w-0">
                    <UserIcon className="flex-shrink-0 w-4 h-4 text-emerald-400" />
                    <span className="font-mono text-xs truncate text-base-content/60">
                      ID: {user.id}
                    </span>
                    <button
                      type="button"
                      onClick={handleCopyId}
                      aria-label="Copy account ID"
                      title="Copy ID"
                      className="flex-shrink-0 p-1 transition-colors rounded-md text-base-content/50 hover:text-emerald-400 hover:bg-base-content/10"
                    >
                      {copiedId ? (
                        <CheckIcon className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <CopyIcon className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                )}

                {memberSince && (
                  <div className="flex items-center gap-2">
                    <CalendarIcon className="flex-shrink-0 w-4 h-4 text-emerald-400" />
                    <span>Member since {memberSince}</span>
                  </div>
                )}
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
                      className="flex-1 input input-bordered input-sm sm:input-md"
                    />
                    <button
                      type="submit"
                      disabled={savingName}
                      className="gap-1.5 h-10 sm:h-12 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm inline-flex items-center justify-center transition-colors disabled:opacity-60"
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
                    <KeyRoundIcon className="w-4 h-4 text-emerald-400" />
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
                        className="input input-bordered input-sm sm:input-md"
                        required
                      />
                    )}
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="New password (min 8 chars)"
                      autoComplete="new-password"
                      className="input input-bordered input-sm sm:input-md"
                      required
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingPassword}
                    className="gap-1.5 btn btn-outline btn-sm sm:btn-md"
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
          </section>

          {/* Vault Overview — 3 Compact Cards */}
          <section className="space-y-3 mv-fade-up">
            <h2 className="text-base font-bold tracking-tight sm:text-lg text-base-content">
              Vault Overview
            </h2>

            {notesLoading ? (
              <div className="flex items-center justify-center py-8 border rounded-2xl mv-vault-surface">
                <LoaderIcon className="w-5 h-5 text-emerald-500 animate-spin" />
              </div>
            ) : notesError ? (
              <div className="border alert mv-vault-surface !border-warning/40 text-base-content rounded-2xl">
                <span className="text-sm">{notesError}</span>
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-2.5 sm:gap-4 mv-stagger">
                {/* 1. Total Notes */}
                <div className="flex flex-col justify-between min-w-0 p-3 border shadow-sm sm:p-5 rounded-2xl mv-vault-surface mv-card-hover">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium truncate sm:text-sm text-base-content/65">
                      Total Notes
                    </span>
                    <FileTextIcon className="flex-shrink-0 w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl text-base-content">
                    {overview.totalCreated}
                  </p>
                  <p className="mt-1 text-[10px] leading-tight sm:text-xs text-base-content/55 truncate">
                    {activeBreakdown}
                  </p>
                </div>

                {/* 2. Summarized Notes */}
                <Link
                  to="/?filter=summarized"
                  className="flex flex-col justify-between min-w-0 p-3 border shadow-sm sm:p-5 group rounded-2xl mv-vault-surface hover:!border-emerald-500/45 mv-card-hover"
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[11px] font-medium truncate sm:text-sm text-base-content/65">
                      <span className="sm:hidden">Summarized</span>
                      <span className="hidden sm:inline">Summarized Notes</span>
                    </span>
                    <SparklesIcon className="flex-shrink-0 w-3.5 h-3.5 sm:w-4 sm:h-4 text-emerald-400" />
                  </div>
                  <p className="mt-2 text-2xl font-extrabold tracking-tight sm:text-3xl text-base-content">
                    {overview.summarizedCount}
                  </p>
                  <p className="mt-1 text-[10px] leading-tight sm:text-xs text-emerald-500/90 group-hover:underline truncate">
                    AI Summaries
                  </p>
                </Link>

                {/* 3. Last Modified */}
                {overview.lastModifiedNote ? (
                  <Link
                    to={`/notes/${overview.lastModifiedNote._id}`}
                    className="flex flex-col justify-between min-w-0 p-3 border shadow-sm sm:p-5 group rounded-2xl mv-vault-surface hover:!border-emerald-500/45 mv-card-hover"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium truncate sm:text-sm text-base-content/65">
                        Last Modified
                      </span>
                      <ClockIcon className="flex-shrink-0 w-3.5 h-3.5 sm:w-4 sm:h-4 text-base-content/50" />
                    </div>
                    <p className="mt-2 text-sm font-bold truncate sm:text-base text-base-content group-hover:text-emerald-400">
                      {overview.lastModifiedNote.title || "Untitled Note"}
                    </p>
                    <p className="mt-1 text-[10px] leading-tight sm:text-xs text-base-content/50 truncate">
                      {formatDate(
                        new Date(
                          overview.lastModifiedNote.updatedAt ||
                            overview.lastModifiedNote.createdAt
                        )
                      )}
                    </p>
                  </Link>
                ) : (
                  <Link
                    to="/create"
                    className="flex flex-col justify-between min-w-0 p-3 border border-dashed sm:p-5 rounded-2xl mv-vault-surface border-base-content/15"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-medium truncate sm:text-sm text-base-content/65">
                        Last Modified
                      </span>
                      <ClockIcon className="flex-shrink-0 w-3.5 h-3.5 sm:w-4 sm:h-4 text-base-content/45" />
                    </div>
                    <p className="mt-2 text-xs font-medium text-base-content/60 sm:text-sm">
                      No notes yet
                    </p>
                    <p className="mt-1 text-[10px] sm:text-xs text-emerald-500">
                      Create one
                    </p>
                  </Link>
                )}
              </div>
            )}
          </section>

          {/* Preferences & Session Card */}
          <section className="space-y-3 mv-fade-up">
            <h2 className="text-base font-bold tracking-tight sm:text-lg text-base-content">
              Preferences &amp; Session
            </h2>

            <div className="overflow-hidden border shadow-sm divide-y rounded-2xl mv-vault-surface divide-base-content/10">
              {/* Workspace Theme Toggle Switch */}
              <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold sm:text-base text-base-content">
                    Workspace Theme
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-base-content/55">
                    Currently using {theme} mode (switches instantly)
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={theme === "dark"}
                  aria-label="Toggle dark mode"
                  onClick={handleToggleTheme}
                  className="inline-flex items-center flex-shrink-0 gap-2 mv-btn-press"
                >
                  <span className="hidden text-xs font-medium sm:inline text-base-content/75">
                    {theme === "dark" ? "Dark Mode" : "Light Mode"}
                  </span>
                  <span
                    className={`relative inline-flex items-center w-12 h-7 p-0.5 rounded-full border transition-colors ${
                      theme === "dark"
                        ? "bg-emerald-500/20 border-emerald-500/45"
                        : "bg-slate-200 border-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-flex items-center justify-center w-[22px] h-[22px] rounded-full shadow-sm transition-transform duration-200 ${
                        theme === "dark"
                          ? "translate-x-5 bg-slate-950 text-emerald-400"
                          : "translate-x-0 bg-white text-amber-500"
                      }`}
                    >
                      {theme === "dark" ? (
                        <MoonIcon className="w-3.5 h-3.5" />
                      ) : (
                        <SunIcon className="w-3.5 h-3.5" />
                      )}
                    </span>
                  </span>
                </button>
              </div>

              {/* Export JSON */}
              <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold sm:text-base text-base-content">
                    Export Your Data
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-base-content/55">
                    Download all notes (including Recycle Bin) as JSON
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleExportData}
                  disabled={exportingData}
                  className="inline-flex items-center flex-shrink-0 gap-1.5 h-9 px-3.5 text-xs sm:text-sm font-medium border rounded-xl mv-vault-control text-base-content hover:!border-base-content/30 disabled:opacity-60 mv-btn-press"
                >
                  {exportingData ? (
                    <LoaderIcon className="w-4 h-4 animate-spin" />
                  ) : (
                    <DownloadIcon className="w-4 h-4" />
                  )}
                  <span>Export JSON</span>
                </button>
              </div>

              {/* Send Feedback */}
              <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold sm:text-base text-base-content">
                    Send Feedback
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-base-content/55">
                    Share bugs, ideas, or suggestions via Google Forms
                  </p>
                </div>
                <a
                  href={SITE_INFO.feedbackUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center flex-shrink-0 gap-1.5 h-9 px-3.5 text-xs sm:text-sm font-medium border rounded-xl mv-vault-control text-base-content hover:!border-base-content/30 mv-btn-press"
                >
                  <MessageSquareIcon className="w-4 h-4" />
                  <span>Feedback</span>
                </a>
              </div>

              {/* Mobile-only Quick Links for Archive & Recycle Bin */}
              <Link
                to="/archive"
                className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors sm:hidden hover:bg-base-content/5"
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold text-base-content">
                  <ArchiveIcon className="w-4 h-4 text-indigo-400" />
                  Archive
                  {archivedCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-indigo-500/15 text-indigo-400">
                      {archivedCount}
                    </span>
                  )}
                </span>
                <ChevronRightIcon className="w-4 h-4 text-base-content/45" />
              </Link>

              <Link
                to="/trash"
                className="flex items-center justify-between gap-4 px-4 py-3.5 transition-colors sm:hidden hover:bg-base-content/5"
              >
                <span className="flex items-center gap-2.5 text-sm font-semibold text-base-content">
                  <Trash2Icon className="w-4 h-4 text-error" />
                  Recycle Bin
                  {trashCount > 0 && (
                    <span className="px-1.5 py-0.5 text-[11px] font-semibold rounded-full bg-error/15 text-error">
                      {trashCount}
                    </span>
                  )}
                </span>
                <ChevronRightIcon className="w-4 h-4 text-base-content/45" />
              </Link>

              {/* Sign Out */}
              <div className="flex items-center justify-between gap-4 px-4 py-4 sm:px-6">
                <div className="min-w-0">
                  <p className="text-sm font-semibold sm:text-base text-base-content">
                    Sign Out
                  </p>
                  <p className="mt-0.5 text-xs sm:text-sm text-base-content/55">
                    End your current MindVault session on this browser
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="inline-flex items-center flex-shrink-0 gap-1.5 h-9 px-3.5 text-xs sm:text-sm font-medium border rounded-xl border-error/35 bg-error/10 text-error hover:bg-error/20 mv-btn-press"
                >
                  <LogOutIcon className="w-4 h-4" />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </section>

          {/* Collapsible Account Deletion / Advanced Settings (opened via gear icon or click) */}
          <section
            ref={dangerSectionRef}
            className="overflow-hidden border shadow-sm rounded-2xl mv-vault-surface"
          >
            <button
              type="button"
              onClick={() => setShowAccountDanger((prev) => !prev)}
              aria-expanded={showAccountDanger}
              className="flex items-center justify-between w-full px-4 py-3.5 text-left transition-colors sm:px-6 hover:bg-base-content/5"
            >
              <span className="flex items-center gap-2 text-sm font-semibold text-base-content/85">
                <AlertTriangleIcon className="w-4 h-4 text-error" />
                Account Deletion
              </span>
              <ChevronRightIcon
                className={`w-4 h-4 text-base-content/50 transition-transform duration-200 ${
                  showAccountDanger ? "rotate-90" : ""
                }`}
              />
            </button>

            {showAccountDanger && (
              <div className="p-4 space-y-4 border-t sm:p-6 border-error/20 bg-error/5 mv-slide-down">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h3 className="text-sm font-semibold sm:text-base text-error">
                      Delete Account Permanently
                    </h3>
                    <p className="mt-1 text-xs sm:text-sm text-base-content/70">
                      Your account is scheduled for permanent deletion in{" "}
                      <strong>5 days</strong>. Sign back in within 5 days to cancel.
                    </p>
                  </div>
                  {!showDeleteConfirm && (
                    <button
                      type="button"
                      onClick={() => setShowDeleteConfirm(true)}
                      className="gap-2 btn btn-error btn-sm flex-shrink-0"
                    >
                      <Trash2Icon className="w-4 h-4" />
                      Delete Account Permanently
                    </button>
                  )}
                </div>

                {showDeleteConfirm && (
                  <form
                    onSubmit={handleDeleteAccount}
                    className="pt-3 space-y-3 border-t border-error/20 mv-slide-down"
                  >
                    <p className="text-xs sm:text-sm text-base-content/85">
                      You will be logged out immediately, and your account plus all notes,
                      images, and embeddings will be permanently deleted in{" "}
                      <strong>5 days</strong> unless you sign back in. Type{" "}
                      <span className="font-mono font-bold">DELETE</span> to confirm.
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={deleteConfirmText}
                        onChange={(e) => setDeleteConfirmText(e.target.value)}
                        placeholder="Type DELETE"
                        className="input input-bordered input-sm sm:input-md"
                        required
                      />
                      {hasPassword && (
                        <input
                          type="password"
                          value={deletePassword}
                          onChange={(e) => setDeletePassword(e.target.value)}
                          placeholder="Confirm with password"
                          className="input input-bordered input-sm sm:input-md"
                          required
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="submit"
                        disabled={deletingAccount || deleteConfirmText.trim() !== "DELETE"}
                        className="gap-1.5 btn btn-error btn-sm"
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
                        className="btn btn-ghost btn-sm"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </section>
        </div>
      </main>

      <MobileBottomNav />
    </div>
  );
}

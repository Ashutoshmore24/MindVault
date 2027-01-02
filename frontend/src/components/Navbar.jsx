import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArchiveIcon,
  BadgeCheckIcon,
  ChevronRightIcon,
  FileTextIcon,
  LogOutIcon,
  MenuIcon,
  MessageSquareIcon,
  MoonIcon,
  PlusIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  Trash2Icon,
  UserIcon,
  XIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import api from "../lib/axios";
import { clearUserDrafts } from "../lib/drafts";
import { useTheme } from "../lib/themeContext";
import { SITE_INFO } from "../data/privacyContent";

const getFirstValue = (value) => (Array.isArray(value) ? value[0] : value) || "";

const getInitials = (name) => {
  if (!name) return "U";
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");
};

export default function Navbar({ user, setUser }) {
  const { theme, toggleTheme } = useTheme();
  const [failedAvatarSrc, setFailedAvatarSrc] = useState(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();

  const avatar = getFirstValue(user?.avatar);
  const email = getFirstValue(user?.email);
  const displayName = user?.name || "MindVault User";
  const showAvatar = Boolean(avatar && failedAvatarSrc !== avatar);

  // Close sidebar on Escape and lock background scrolling while open
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [mobileMenuOpen]);

  const handleToggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    toggleTheme();
    toast.success(`Switched to ${nextTheme} mode`, { id: "theme-switch" });
  };

  const handleLogout = async () => {
    setMobileMenuOpen(false);
    try {
      await api.get("/auth/logout");
      clearUserDrafts(user?.id || user?._id);
      sessionStorage.removeItem("logged-in-toast");
      setUser?.(null);
      toast.success("Logged out securely");
      navigate("/login");
    } catch (error) {
      console.error("Logout error:", error);
      toast.error("Failed to log out cleanly");
    }
  };

  const closeMenu = () => setMobileMenuOpen(false);

  const sidebarLinkClass = (path) => {
    const active = location.pathname === path;
    return `group flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors mv-btn-press ${
      active
        ? "bg-emerald-500/15 text-emerald-500 border border-emerald-500/25"
        : "text-base-content/80 hover:bg-base-content/10 hover:text-base-content border border-transparent"
    }`;
  };

  const renderAvatar = (sizeClass = "w-9 h-9", textClass = "text-xs") =>
    showAvatar ? (
      <img
        src={avatar}
        alt={displayName}
        referrerPolicy="no-referrer"
        onError={() => setFailedAvatarSrc(avatar)}
        className={`object-cover ${sizeClass}`}
      />
    ) : (
      <span className={`${textClass} font-bold text-emerald-500`}>
        {getInitials(displayName)}
      </span>
    );

  // Render drawer in a portal so header backdrop-filter never clips `position: fixed`
  const sidebarPortal =
    mobileMenuOpen && typeof document !== "undefined"
      ? createPortal(
          <div className="md:hidden">
            {/* Scrim Backdrop */}
            <div
              className="fixed inset-0 z-[60] bg-black/55 backdrop-blur-[3px] mv-fade-in"
              onClick={closeMenu}
              aria-hidden="true"
            />

            {/* Right Slide-Over Sidebar */}
            <aside
              id="mobile-nav-sidebar"
              role="dialog"
              aria-modal="true"
              aria-label="Navigation sidebar"
              className="fixed inset-y-0 right-0 z-[70] flex flex-col w-[min(308px,85vw)] border-l shadow-2xl mv-sidebar-panel mv-drawer-in"
            >
              {/* Sidebar Top Header */}
              <div className="flex items-center justify-between h-16 px-4 border-b border-base-content/10 flex-shrink-0">
                <Link
                  to="/"
                  onClick={closeMenu}
                  className="flex items-center gap-2.5 focus:outline-none"
                >
                  <span className="flex items-center justify-center overflow-hidden border shadow-sm w-8 h-8 rounded-xl border-emerald-500/30 bg-base-100">
                    <img
                      src="/mindvault_logo.webp"
                      alt="MindVault logo"
                      width="32"
                      height="32"
                      className="object-cover w-full h-full"
                    />
                  </span>
                  <span className="text-base font-extrabold tracking-tight text-base-content">
                    Mind<span className="text-emerald-500">Vault</span>
                  </span>
                </Link>

                <button
                  type="button"
                  onClick={closeMenu}
                  aria-label="Close navigation sidebar"
                  className="flex items-center justify-center w-9 h-9 border rounded-xl mv-vault-control text-base-content/75 hover:text-base-content mv-btn-press"
                >
                  <XIcon className="w-4 h-4" />
                </button>
              </div>

              {/* Scrollable Middle */}
              <div className="flex-1 px-3 py-4 overflow-y-auto space-y-5 no-scrollbar">
                {/* Account Summary Card */}
                {user && (
                  <Link
                    to="/profile"
                    onClick={closeMenu}
                    className="flex items-center gap-3 p-3 transition-colors border rounded-2xl mv-vault-control hover:!border-emerald-500/40"
                  >
                    <div className="flex items-center justify-center flex-shrink-0 w-11 h-11 overflow-hidden rounded-full ring-2 ring-emerald-500/45 bg-emerald-500/15">
                      {renderAvatar("w-full h-full", "text-sm")}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="text-sm font-bold truncate text-base-content">
                          {displayName}
                        </p>
                        {user?.isEmailVerified && (
                          <BadgeCheckIcon className="flex-shrink-0 w-3.5 h-3.5 text-emerald-500" />
                        )}
                      </div>
                      {email && (
                        <p className="text-xs truncate text-base-content/55">{email}</p>
                      )}
                    </div>
                    <ChevronRightIcon className="flex-shrink-0 w-4 h-4 text-base-content/40" />
                  </Link>
                )}

                {user ? (
                  <>
                    {/* Workspace Group */}
                    <div className="space-y-1">
                      <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-base-content/45">
                        Workspace
                      </p>
                      <Link to="/" onClick={closeMenu} className={sidebarLinkClass("/")}>
                        <span className="flex items-center gap-3">
                          <FileTextIcon className="w-4 h-4 text-emerald-500" />
                          <span>All Notes</span>
                        </span>
                      </Link>
                      <Link to="/ask" onClick={closeMenu} className={sidebarLinkClass("/ask")}>
                        <span className="flex items-center gap-3">
                          <SparklesIcon className="w-4 h-4 text-violet-400" />
                          <span>Ask Your Notes</span>
                        </span>
                        <span className="px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-violet-500/15 text-violet-400">
                          AI
                        </span>
                      </Link>
                      <Link
                        to="/create"
                        onClick={closeMenu}
                        className={sidebarLinkClass("/create")}
                      >
                        <span className="flex items-center gap-3">
                          <PlusIcon className="w-4 h-4 text-emerald-500" />
                          <span>New Note</span>
                        </span>
                      </Link>
                    </div>

                    {/* Library Group */}
                    <div className="space-y-1">
                      <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-base-content/45">
                        Library
                      </p>
                      <Link
                        to="/archive"
                        onClick={closeMenu}
                        className={sidebarLinkClass("/archive")}
                      >
                        <span className="flex items-center gap-3">
                          <ArchiveIcon className="w-4 h-4 text-indigo-400" />
                          <span>Archive</span>
                        </span>
                      </Link>
                      <Link
                        to="/trash"
                        onClick={closeMenu}
                        className={sidebarLinkClass("/trash")}
                      >
                        <span className="flex items-center gap-3">
                          <Trash2Icon className="w-4 h-4 text-error" />
                          <span>Recycle Bin</span>
                        </span>
                      </Link>
                      <Link
                        to="/profile"
                        onClick={closeMenu}
                        className={sidebarLinkClass("/profile")}
                      >
                        <span className="flex items-center gap-3">
                          <UserIcon className="w-4 h-4 text-emerald-500" />
                          <span>Profile &amp; Settings</span>
                        </span>
                      </Link>
                    </div>
                  </>
                ) : (
                  <div className="space-y-1">
                    <Link
                      to="/login"
                      onClick={closeMenu}
                      className={sidebarLinkClass("/login")}
                    >
                      <span className="flex items-center gap-3">
                        <UserIcon className="w-4 h-4 text-emerald-500" />
                        <span>Sign In</span>
                      </span>
                    </Link>
                  </div>
                )}

                {/* Support & Legal */}
                <div className="pt-2 space-y-1 border-t border-base-content/10">
                  <p className="px-3 pb-1 text-[11px] font-semibold tracking-wider uppercase text-base-content/45">
                    More
                  </p>
                  <a
                    href={SITE_INFO.feedbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={closeMenu}
                    className="flex items-center gap-3 px-3 py-2 text-sm font-medium transition-colors rounded-xl text-base-content/75 hover:bg-base-content/10 hover:text-base-content"
                  >
                    <MessageSquareIcon className="w-4 h-4 text-base-content/55" />
                    <span>Send Feedback</span>
                  </a>
                  <Link
                    to="/privacy"
                    onClick={closeMenu}
                    className={sidebarLinkClass("/privacy")}
                  >
                    <span className="flex items-center gap-3">
                      <ShieldCheckIcon className="w-4 h-4 text-base-content/55" />
                      <span>Privacy Policy</span>
                    </span>
                  </Link>
                </div>
              </div>

              {/* Sticky Sidebar Footer */}
              <div className="p-3 space-y-2.5 border-t border-base-content/10 pb-[calc(0.9rem+env(safe-area-inset-bottom))] flex-shrink-0">
                <button
                  type="button"
                  role="switch"
                  aria-checked={theme === "dark"}
                  onClick={handleToggleTheme}
                  className="flex items-center justify-between w-full px-3 py-2.5 text-sm font-medium border rounded-xl mv-vault-control text-base-content/85 hover:text-base-content mv-btn-press"
                >
                  <span className="flex items-center gap-2.5">
                    {theme === "dark" ? (
                      <MoonIcon className="w-4 h-4 text-emerald-400" />
                    ) : (
                      <SunIcon className="w-4 h-4 text-amber-500" />
                    )}
                    <span>{theme === "dark" ? "Dark Mode" : "Light Mode"}</span>
                  </span>
                  <span
                    className={`relative inline-flex items-center w-11 h-6 p-0.5 rounded-full border transition-colors ${
                      theme === "dark"
                        ? "bg-emerald-500/20 border-emerald-500/45"
                        : "bg-slate-200 border-slate-300"
                    }`}
                  >
                    <span
                      className={`inline-block w-[18px] h-[18px] rounded-full shadow-sm transition-transform duration-200 ${
                        theme === "dark"
                          ? "translate-x-5 bg-emerald-400"
                          : "translate-x-0 bg-white"
                      }`}
                    />
                  </span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center justify-center w-full gap-2 h-10 text-sm font-semibold transition-colors border rounded-xl border-error/30 bg-error/10 text-error hover:bg-error/20 mv-btn-press"
                  >
                    <LogOutIcon className="w-4 h-4" />
                    <span>Sign Out</span>
                  </button>
                )}
              </div>
            </aside>
          </div>,
          document.body
        )
      : null;

  return (
    <>
      <header className="sticky top-0 z-50 px-3 pt-3 pb-1 pointer-events-none sm:px-6 sm:pt-3.5">
        <div className="flex items-center justify-between h-14 max-w-6xl gap-3 px-2.5 pl-2.5 sm:px-3 sm:pl-3 mx-auto border rounded-full pointer-events-auto mv-vault-navbar backdrop-blur-2xl transition-all duration-300">
          {/* Brand */}
          <Link
            to="/"
            onClick={closeMenu}
            className="flex items-center gap-2.5 flex-shrink-0 pl-0.5 pr-2 py-1 rounded-full group focus:outline-none transition-colors hover:bg-base-content/5"
          >
            <span className="flex items-center justify-center overflow-hidden transition-transform duration-300 border rounded-full shadow-sm w-9 h-9 border-emerald-500/35 bg-base-100 shadow-emerald-500/15 group-hover:scale-105">
              <img
                src="/mindvault_logo.webp"
                alt="MindVault logo"
                width="36"
                height="36"
                className="object-cover w-full h-full"
              />
            </span>
            <span className="text-[17px] font-extrabold tracking-tight sm:text-lg text-base-content">
              Mind<span className="text-emerald-500">Vault</span>
            </span>
          </Link>

          {/* Desktop Right Controls (profile icon only — rounded pill aesthetic) */}
          <div className="items-center hidden gap-1.5 md:flex">
            {user && (
              <Link
                to="/ask"
                aria-label="Ask your notes"
                className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-sm font-semibold border transition-all duration-200 mv-btn-press ${
                  location.pathname === "/ask"
                    ? "mv-smart-pill-active"
                    : "mv-nav-pill text-base-content/85 hover:text-base-content hover:!border-violet-400/55 hover:shadow-[0_0_16px_rgba(139,92,246,0.2)]"
                }`}
              >
                <SparklesIcon
                  className={`w-3.5 h-3.5 ${
                    location.pathname === "/ask" ? "text-white" : "text-violet-400"
                  }`}
                />
                <span>Ask AI</span>
              </Link>
            )}

            {user && (
              <Link
                to="/create"
                aria-label="New note"
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-sm shadow-emerald-500/25 hover:shadow-[0_0_18px_rgba(16,185,129,0.35)] transition-all duration-200 mv-btn-press"
              >
                <PlusIcon className="w-4 h-4 stroke-[2.5]" />
                <span>New Note</span>
              </Link>
            )}

            <span className="w-px h-5 mx-1.5 bg-base-content/15" aria-hidden="true" />

            <button
              type="button"
              onClick={handleToggleTheme}
              aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="flex items-center justify-center border rounded-full h-9 w-9 mv-nav-pill text-base-content/80 hover:text-base-content hover:!border-base-content/30 transition-all duration-200 mv-btn-press"
            >
              {theme === "dark" ? (
                <SunIcon key="sun" className="w-4 h-4 text-amber-400 mv-icon-pop" />
              ) : (
                <MoonIcon key="moon" className="w-4 h-4 text-slate-700 mv-icon-pop" />
              )}
            </button>

            {user ? (
              <Link
                to="/profile"
                aria-label="Open profile"
                title={`${displayName} — Profile`}
                className={`flex items-center justify-center flex-shrink-0 overflow-hidden transition-all duration-200 rounded-full w-9 h-9 ring-2 hover:scale-105 bg-emerald-500/15 ${
                  location.pathname === "/profile"
                    ? "ring-emerald-400 shadow-[0_0_18px_rgba(16,185,129,0.38)]"
                    : "ring-emerald-500/45 hover:ring-emerald-400"
                }`}
              >
                {renderAvatar("w-full h-full", "text-xs")}
              </Link>
            ) : (
              <Link
                to="/login"
                className="flex items-center px-4 h-9 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-sm shadow-emerald-500/25 transition-all duration-200"
              >
                Sign In
              </Link>
            )}
          </div>

          {/* Mobile Right Controls (pill-rounded quick capture + hamburger) */}
          <div className="flex items-center gap-1.5 md:hidden">
            {user && (
              <Link
                to="/create"
                onClick={closeMenu}
                aria-label="New note"
                className="flex items-center justify-center w-9 h-9 rounded-full bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm shadow-emerald-500/25 transition-all duration-200 mv-btn-press"
              >
                <PlusIcon className="w-4 h-4 stroke-[2.5]" />
              </Link>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close navigation sidebar" : "Open navigation sidebar"}
              aria-expanded={mobileMenuOpen}
              aria-controls="mobile-nav-sidebar"
              className="flex items-center justify-center border w-9 h-9 rounded-full mv-nav-pill text-base-content hover:!border-base-content/30 transition-all duration-200 mv-btn-press"
            >
              {mobileMenuOpen ? (
                <XIcon key="close" className="w-4 h-4 mv-icon-pop" />
              ) : (
                <MenuIcon key="menu" className="w-4 h-4 mv-icon-pop" />
              )}
            </button>
          </div>
        </div>
      </header>

      {sidebarPortal}
    </>
  );
}

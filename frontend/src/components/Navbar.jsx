import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  ArchiveIcon,
  FileTextIcon,
  LogOutIcon,
  MenuIcon,
  MoonIcon,
  PlusIcon,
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

  // Close mobile drawer when Escape is pressed
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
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

  const navLinkClass = (path) =>
    `flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
      location.pathname === path
        ? "bg-emerald-500/15 text-emerald-500"
        : "text-base-content/80 hover:bg-base-200/80 hover:text-base-content"
    }`;

  return (
    <header className="sticky top-0 z-50 border-b border-base-content/10 bg-base-100/75 backdrop-blur-xl">
      <div className="flex items-center justify-between h-16 max-w-6xl gap-2 px-3 mx-auto sm:px-6">
        {/* Brand */}
        <Link
          to="/"
          onClick={closeMenu}
          className="flex items-center gap-2.5 flex-shrink-0 group focus:outline-none"
        >
          <span className="flex items-center justify-center overflow-hidden transition-transform duration-200 border shadow-sm w-9 h-9 rounded-xl border-emerald-500/30 bg-base-100 group-hover:scale-105">
            <img
              src="/mindvault_logo.webp"
              alt="MindVault logo"
              width="36"
              height="36"
              className="object-cover w-full h-full"
            />
          </span>
          <span className="text-lg font-extrabold tracking-tight sm:text-xl text-base-content">
            Mind<span className="text-emerald-500">Vault</span>
          </span>
        </Link>

        {/* Desktop Right Controls (clean layout preserved) */}
        <div className="items-center hidden gap-2.5 md:flex">
          {user && (
            <Link
              to="/ask"
              aria-label="Ask your notes"
              className={`flex items-center gap-1.5 h-9 px-3 rounded-xl text-sm font-medium border transition-colors mv-btn-press ${
                location.pathname === "/ask"
                  ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-500"
                  : "border-base-content/10 bg-base-200/60 hover:bg-base-200 text-base-content/85 hover:text-emerald-500"
              }`}
            >
              <SparklesIcon className="w-4 h-4 text-emerald-500" />
              <span>Ask</span>
            </Link>
          )}
          {user && (
            <Link
              to="/create"
              aria-label="New note"
              className="flex items-center gap-1.5 h-9 px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-sm shadow-emerald-500/20 mv-btn-press"
            >
              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
              <span>New Note</span>
            </Link>
          )}

          {/* Instant Theme Toggle */}
          <button
            type="button"
            onClick={handleToggleTheme}
            aria-label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            title={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
            className="flex items-center justify-center border h-9 w-9 rounded-xl border-base-content/10 bg-base-200/60 hover:bg-base-200 text-base-content/80 hover:text-base-content mv-btn-press"
          >
            {theme === "dark" ? (
              <SunIcon key="sun" className="w-4 h-4 text-amber-400 mv-icon-pop" />
            ) : (
              <MoonIcon key="moon" className="w-4 h-4 text-slate-700 mv-icon-pop" />
            )}
          </button>

          {/* Profile Icon Only (links to /profile) */}
          {user ? (
            <Link
              to="/profile"
              aria-label="Open profile"
              title={`${displayName} — Profile`}
              className="flex items-center justify-center flex-shrink-0 overflow-hidden transition-all rounded-full w-9 h-9 ring-2 ring-emerald-500/40 hover:ring-emerald-400 hover:scale-105 bg-emerald-500/15"
            >
              {showAvatar ? (
                <img
                  src={avatar}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setFailedAvatarSrc(avatar)}
                  className="object-cover w-full h-full"
                />
              ) : (
                <span className="text-xs font-bold text-emerald-500">
                  {getInitials(displayName)}
                </span>
              )}
            </Link>
          ) : (
            <Link
              to="/login"
              className="flex items-center px-3.5 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm transition-colors"
            >
              Sign In
            </Link>
          )}
        </div>

        {/* Mobile Right Controls (quick New Note + Hamburger toggle) */}
        <div className="flex items-center gap-2 md:hidden">
          {user && (
            <Link
              to="/create"
              onClick={closeMenu}
              aria-label="New note"
              className="flex items-center justify-center w-9 h-9 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-sm shadow-emerald-500/20 mv-btn-press"
            >
              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
            aria-expanded={mobileMenuOpen}
            aria-controls="mobile-nav-menu"
            className="flex items-center justify-center border w-9 h-9 rounded-xl border-base-content/15 bg-base-200/70 hover:bg-base-200 text-base-content mv-btn-press"
          >
            {mobileMenuOpen ? (
              <XIcon key="close" className="w-5 h-5 mv-icon-pop" />
            ) : (
              <MenuIcon key="menu" className="w-5 h-5 mv-icon-pop" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile Dropdown Drawer + Click-Outside Backdrop */}
      {mobileMenuOpen && (
        <>
          <div
            className="fixed inset-x-0 bottom-0 top-16 z-40 bg-black/35 backdrop-blur-[2px] md:hidden mv-fade-in"
            onClick={closeMenu}
            aria-hidden="true"
          />
          <nav
            id="mobile-nav-menu"
            aria-label="Mobile navigation"
            className="absolute inset-x-0 z-50 border-b shadow-2xl top-16 md:hidden border-base-content/10 bg-base-100/95 backdrop-blur-xl mv-slide-down"
          >
            <div className="max-w-6xl px-3 py-4 mx-auto space-y-3 sm:px-6">
              {user && (
                <Link
                  to="/profile"
                  onClick={closeMenu}
                  className="flex items-center gap-3 p-3 transition-colors border rounded-2xl border-base-content/10 bg-base-200/40 hover:bg-base-200/80"
                >
                  <div className="flex items-center justify-center flex-shrink-0 w-10 h-10 overflow-hidden rounded-full ring-2 ring-emerald-500/40 bg-emerald-500/15">
                    {showAvatar ? (
                      <img
                        src={avatar}
                        alt={displayName}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedAvatarSrc(avatar)}
                        className="object-cover w-full h-full"
                      />
                    ) : (
                      <span className="text-sm font-bold text-emerald-500">
                        {getInitials(displayName)}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="text-sm font-semibold truncate text-base-content">
                      {displayName}
                    </p>
                    {email && (
                      <p className="text-xs truncate text-base-content/60">{email}</p>
                    )}
                  </div>
                </Link>
              )}

              <div className="space-y-1">
                {user ? (
                  <>
                    <Link to="/" onClick={closeMenu} className={navLinkClass("/")}>
                      <FileTextIcon className="w-4 h-4 text-emerald-500" />
                      All Notes
                    </Link>
                    <Link to="/ask" onClick={closeMenu} className={navLinkClass("/ask")}>
                      <SparklesIcon className="w-4 h-4 text-emerald-500" />
                      Ask Your Notes
                    </Link>
                    <Link to="/create" onClick={closeMenu} className={navLinkClass("/create")}>
                      <PlusIcon className="w-4 h-4 text-emerald-500" />
                      New Note
                    </Link>
                    <Link to="/profile" onClick={closeMenu} className={navLinkClass("/profile")}>
                      <UserIcon className="w-4 h-4 text-emerald-500" />
                      Profile
                    </Link>
                    <Link to="/archive" onClick={closeMenu} className={navLinkClass("/archive")}>
                      <ArchiveIcon className="w-4 h-4 text-indigo-400" />
                      Archive
                    </Link>
                    <Link to="/trash" onClick={closeMenu} className={navLinkClass("/trash")}>
                      <Trash2Icon className="w-4 h-4 text-error" />
                      Recycle Bin
                    </Link>
                  </>
                ) : (
                  <Link to="/login" onClick={closeMenu} className={navLinkClass("/login")}>
                    <UserIcon className="w-4 h-4 text-emerald-500" />
                    Sign In
                  </Link>
                )}
              </div>

              <div className="pt-2 space-y-1 border-t border-base-content/10">
                <button
                  type="button"
                  onClick={handleToggleTheme}
                  className="flex items-center justify-between w-full px-3.5 py-2.5 text-sm font-medium transition-colors rounded-xl text-base-content/80 hover:bg-base-200/80 hover:text-base-content"
                >
                  <span className="flex items-center gap-3">
                    {theme === "dark" ? (
                      <SunIcon className="w-4 h-4 text-amber-400" />
                    ) : (
                      <MoonIcon className="w-4 h-4 text-slate-700" />
                    )}
                    {theme === "dark" ? "Light Mode" : "Dark Mode"}
                  </span>
                  <span className="text-[11px] font-semibold tracking-wider uppercase text-base-content/45">
                    {theme}
                  </span>
                </button>

                {user && (
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="flex items-center w-full gap-3 px-3.5 py-2.5 text-sm font-medium transition-colors rounded-xl text-error hover:bg-error/10"
                  >
                    <LogOutIcon className="w-4 h-4" />
                    Sign Out
                  </button>
                )}
              </div>
            </div>
          </nav>
        </>
      )}
    </header>
  );
}

import { useState } from "react";
import { Link } from "react-router-dom";
import { MoonIcon, PlusIcon, SunIcon } from "lucide-react";
import toast from "react-hot-toast";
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

export default function Navbar({ user }) {
  const { theme, toggleTheme } = useTheme();
  const [failedAvatarSrc, setFailedAvatarSrc] = useState(null);

  const avatar = getFirstValue(user?.avatar);
  const displayName = user?.name || "MindVault User";
  const showAvatar = Boolean(avatar && failedAvatarSrc !== avatar);

  const handleToggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark";
    toggleTheme();
    toast.success(`Switched to ${nextTheme} mode`, { id: "theme-switch" });
  };

  return (
    <header className="sticky top-0 z-50 border-b border-base-content/10 bg-base-100/75 backdrop-blur-xl">
      <div className="flex items-center justify-between h-16 max-w-6xl gap-2 px-3 mx-auto sm:px-6">
        {/* Brand */}
        <Link
          to="/"
          className="flex items-center gap-2.5 flex-shrink-0 group focus:outline-none"
        >
          <span className="flex items-center justify-center overflow-hidden transition-transform duration-200 border shadow-sm w-9 h-9 rounded-xl border-emerald-500/30 bg-base-100 group-hover:scale-105">
            <img
              src="/mindvault_logo.png"
              alt="MindVault logo"
              className="object-cover w-full h-full"
            />
          </span>
          <span className="text-lg font-extrabold tracking-tight sm:text-xl text-base-content">
            Mind<span className="text-emerald-500">Vault</span>
          </span>
        </Link>

        {/* Right Controls */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          {user && (
            <Link
              to="/create"
              aria-label="New note"
              className="flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-semibold text-sm shadow-sm shadow-emerald-500/20 mv-btn-press"
            >
              <PlusIcon className="w-4 h-4 stroke-[2.5]" />
              <span className="hidden sm:inline">New Note</span>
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
              className="flex items-center justify-center overflow-hidden transition-all rounded-full w-9 h-9 ring-2 ring-emerald-500/40 hover:ring-emerald-400 hover:scale-105 bg-emerald-500/15 flex-shrink-0"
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
      </div>
    </header>
  );
}

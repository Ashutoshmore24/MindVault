import { FileTextIcon, SearchIcon, SparklesIcon, UserIcon } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router-dom";

export default function MobileBottomNav({ onSearchClick }) {
  const location = useLocation();
  const navigate = useNavigate();

  const isNotes = location.pathname === "/";
  const isAsk = location.pathname === "/ask";
  const isAccount = location.pathname === "/profile";

  const handleSearch = () => {
    if (onSearchClick) {
      onSearchClick();
      return;
    }
    navigate("/?focus=search");
  };

  const tabClass = (active) =>
    `flex flex-col items-center justify-center gap-0.5 py-2 px-1 rounded-xl text-[11px] font-medium transition-colors mv-btn-press ${
      active
        ? "bg-emerald-500/15 text-emerald-500"
        : "text-base-content/55 hover:text-base-content"
    }`;

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed inset-x-0 bottom-0 z-40 border-t sm:hidden mv-vault-control backdrop-blur-xl pb-[env(safe-area-inset-bottom)]"
    >
      <div className="grid grid-cols-4 gap-1 px-2 py-1.5">
        <Link to="/" className={tabClass(isNotes)} aria-current={isNotes ? "page" : undefined}>
          <FileTextIcon className="w-5 h-5" />
          <span>Notes</span>
        </Link>

        <Link to="/ask" className={tabClass(isAsk)} aria-current={isAsk ? "page" : undefined}>
          <SparklesIcon className="w-5 h-5" />
          <span>Ask AI</span>
        </Link>

        <button type="button" onClick={handleSearch} className={tabClass(false)}>
          <SearchIcon className="w-5 h-5" />
          <span>Search</span>
        </button>

        <Link
          to="/profile"
          className={tabClass(isAccount)}
          aria-current={isAccount ? "page" : undefined}
        >
          <UserIcon className="w-5 h-5" />
          <span>Account</span>
        </Link>
      </div>
    </nav>
  );
}

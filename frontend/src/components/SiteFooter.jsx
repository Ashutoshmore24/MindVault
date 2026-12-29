import { Link, useLocation } from "react-router-dom";
import { MailIcon, MessageSquareIcon } from "lucide-react";
import { useTheme } from "../lib/themeContext";
import { SITE_INFO, isValidEmailPlaceholderResolved } from "../data/privacyContent";

const PRODUCT_LINKS = [
  { hash: "#features", label: "Features" },
  { hash: "#how-it-works", label: "How it works" },
  { hash: "#faq", label: "FAQ" },
  { hash: "#contact", label: "Contact" },
];

const ACCOUNT_LINKS = [
  { to: "/login", label: "Sign In" },
  { to: "/login?mode=signup", label: "Sign Up" },
];

export default function SiteFooter() {
  const { theme } = useTheme();
  const isDark = theme === "dark";
  const { pathname } = useLocation();
  const isHome = pathname === "/";
  const currentYear = new Date().getFullYear();
  const hasRealEmail = isValidEmailPlaceholderResolved(SITE_INFO.contactEmail);

  const focusRing =
    "rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 " +
    (isDark ? "focus-visible:ring-offset-[#060913]" : "focus-visible:ring-offset-white");

  const linkClass = `inline-flex items-center text-sm transition-colors ${
    isDark
      ? "text-slate-400 hover:text-violet-300"
      : "text-slate-600 hover:text-violet-700"
  } ${focusRing}`;

  const headingClass = `text-xs font-semibold tracking-wider uppercase ${
    isDark ? "text-slate-200" : "text-slate-900"
  }`;

  const handleSectionClick = (e, hash) => {
    if (!isHome) return;
    const target = document.getElementById(hash.slice(1));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    window.history.replaceState(null, "", hash);
  };

  return (
    <footer
      className={`border-t transition-colors duration-200 ${
        isDark
          ? "bg-[#060913]/90 border-white/10 text-slate-400"
          : "bg-white/90 border-slate-200/90 text-slate-600"
      }`}
    >
      <div className="max-w-6xl px-4 py-12 mx-auto sm:px-6 lg:py-14">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-2 lg:grid-cols-12">
          {/* Brand column */}
          <div className="space-y-3 lg:col-span-4">
            <Link
              to="/"
              className={`inline-flex items-center gap-2.5 ${focusRing}`}
            >
              <span className="flex items-center justify-center w-9 h-9 overflow-hidden rounded-xl bg-[#0e1026] ring-1 ring-violet-500/35 shadow-sm flex-shrink-0">
                <img
                  src="/mindvault_logo.webp"
                  alt="MindVault logo"
                  width="36"
                  height="36"
                  loading="lazy"
                  className="object-cover w-full h-full scale-[1.45]"
                />
              </span>
              <span
                className={`text-lg font-extrabold tracking-tight ${
                  isDark ? "text-slate-100" : "text-slate-900"
                }`}
              >
                Mind
                <span className="text-transparent bg-gradient-to-r from-[#8b5cf6] to-[#3b82f6] bg-clip-text">
                  Vault
                </span>
              </span>
            </Link>
            <p className="max-w-xs text-sm leading-relaxed">
              {SITE_INFO.tagline} A fast, Markdown-first note-taking workspace
              with voice notes, Gemini AI tools, and typo-tolerant search.
            </p>
          </div>

          {/* Link columns */}
          <div className="grid grid-cols-2 gap-8 sm:grid-cols-4 lg:col-span-8">
            <nav aria-label="Product links" className="space-y-3">
              <h2 className={headingClass}>Product</h2>
              <ul className="space-y-2.5">
                {PRODUCT_LINKS.map((item) => (
                  <li key={item.hash}>
                    {isHome ? (
                      <a
                        href={item.hash}
                        onClick={(e) => handleSectionClick(e, item.hash)}
                        className={linkClass}
                      >
                        {item.label}
                      </a>
                    ) : (
                      <Link to={`/${item.hash}`} className={linkClass}>
                        {item.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Account links" className="space-y-3">
              <h2 className={headingClass}>Account</h2>
              <ul className="space-y-2.5">
                {ACCOUNT_LINKS.map((item) => (
                  <li key={item.to}>
                    <Link to={item.to} className={linkClass}>
                      {item.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>

            <nav aria-label="Legal links" className="space-y-3">
              <h2 className={headingClass}>Legal</h2>
              <ul className="space-y-2.5">
                <li>
                  <Link to="/privacy" className={linkClass}>
                    Privacy Policy
                  </Link>
                </li>
              </ul>
            </nav>

            <nav aria-label="Connect links" className="space-y-3">
              <h2 className={headingClass}>Connect</h2>
              <ul className="space-y-2.5">
                <li>
                  <a
                    href={SITE_INFO.githubUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass} gap-1.5`}
                  >
                    <svg
                      className="flex-shrink-0 w-4 h-4 fill-current"
                      viewBox="0 0 24 24"
                      aria-hidden="true"
                    >
                      <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.02 1.75 2.68 1.24 3.34.95.1-.74.4-1.24.73-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                    </svg>
                    <span>GitHub</span>
                  </a>
                </li>
                <li>
                  <a
                    href={SITE_INFO.feedbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={`${linkClass} gap-1.5`}
                  >
                    <MessageSquareIcon className="flex-shrink-0 w-4 h-4" aria-hidden="true" />
                    <span>Feedback</span>
                  </a>
                </li>
                <li>
                  {hasRealEmail ? (
                    <a
                      href={`mailto:${SITE_INFO.contactEmail}`}
                      className={`${linkClass} gap-1.5 break-all`}
                    >
                      <MailIcon className="flex-shrink-0 w-4 h-4" aria-hidden="true" />
                      <span>{SITE_INFO.contactEmail}</span>
                    </a>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-sm break-all">
                      <MailIcon className="flex-shrink-0 w-4 h-4" aria-hidden="true" />
                      <span>{SITE_INFO.contactEmail}</span>
                    </span>
                  )}
                </li>
              </ul>
            </nav>
          </div>
        </div>

        <div
          className={`flex flex-col items-center justify-between gap-2 pt-8 mt-10 text-xs border-t sm:flex-row ${
            isDark ? "border-white/10 text-slate-500" : "border-slate-200 text-slate-500"
          }`}
        >
          <p>
            &copy; {currentYear} {SITE_INFO.name}. {SITE_INFO.tagline}
          </p>
          <p>Built with transparency—no ads or tracking cookies.</p>
        </div>
      </div>
    </footer>
  );
}

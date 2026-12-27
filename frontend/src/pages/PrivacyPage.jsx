import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  InfoIcon,
  MenuIcon,
  MoonIcon,
  ShieldCheckIcon,
  SunIcon,
  XIcon,
} from "lucide-react";
import { useTheme } from "../lib/themeContext";
import { useDocumentSeo } from "../lib/seo";
import SiteFooter from "../components/SiteFooter";
import {
  PRIVACY_META,
  PRIVACY_SECTIONS,
  isValidEmailPlaceholderResolved,
} from "../data/privacyContent";

export default function PrivacyPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  useDocumentSeo({
    title: PRIVACY_META.title,
    description: PRIVACY_META.description,
    robots: "index, follow",
    canonical: PRIVACY_META.canonical,
  });

  useEffect(() => {
    const hash = window.location.hash;
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: "auto", block: "start" });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "auto" });
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  const glassCard = isDark
    ? "bg-[#0d1424]/75 border-white/10 backdrop-blur-xl shadow-xl shadow-black/25"
    : "bg-white/85 border-slate-200/90 backdrop-blur-xl shadow-sm shadow-slate-300/35";

  const mutedText = isDark ? "text-slate-400" : "text-slate-600";
  const bodyText = isDark ? "text-slate-300" : "text-slate-700";

  const focusRing =
    "rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 focus-visible:ring-offset-2 " +
    (isDark ? "focus-visible:ring-offset-[#060913]" : "focus-visible:ring-offset-white");

  const hasRealEmail = isValidEmailPlaceholderResolved(PRIVACY_META.contactEmail);

  return (
    <div
      className={`relative min-h-[100dvh] flex flex-col transition-colors duration-200 overflow-x-clip ${
        isDark ? "lp-bg-dark text-slate-100" : "lp-bg-light text-slate-900"
      }`}
    >
      {/* Subtle architectural grid overlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[560px] [mask-image:linear-gradient(to_bottom,black,transparent)] ${
          isDark ? "lp-grid-dark" : "lp-grid-light"
        }`}
      />

      {/* Sticky Header */}
      <header
        className={`sticky top-0 z-50 border-b backdrop-blur-xl ${
          isDark
            ? "bg-[#060913]/85 border-white/10"
            : "bg-white/85 border-slate-200/80"
        }`}
      >
        <div className="flex items-center justify-between h-16 max-w-6xl gap-2 px-3 mx-auto sm:gap-3 sm:px-6">
          <Link
            to="/"
            onClick={() => setMobileMenuOpen(false)}
            className={`flex items-center gap-2 sm:gap-2.5 flex-shrink-0 whitespace-nowrap ${focusRing}`}
          >
            <span className="flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 overflow-hidden rounded-xl bg-[#0e1026] ring-1 ring-violet-500/35 shadow-sm flex-shrink-0">
              <img
                src="/mindvault_logo.webp"
                alt="MindVault logo"
                width="36"
                height="36"
                className="object-cover w-full h-full scale-[1.45]"
              />
            </span>
            <span className="text-base font-extrabold tracking-tight sm:text-xl">
              Mind
              <span className="text-transparent bg-gradient-to-r from-[#8b5cf6] to-[#3b82f6] bg-clip-text">
                Vault
              </span>
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className={`hidden md:flex items-center gap-5 lg:gap-6 text-sm font-medium ${mutedText}`}
          >
            <Link to="/#features" className={`transition-colors whitespace-nowrap hover:text-violet-400 ${focusRing}`}>
              Features
            </Link>
            <Link to="/#how-it-works" className={`transition-colors whitespace-nowrap hover:text-violet-400 ${focusRing}`}>
              How it Works
            </Link>
            <Link to="/#faq" className={`transition-colors whitespace-nowrap hover:text-violet-400 ${focusRing}`}>
              FAQ
            </Link>
            <span className="font-semibold text-violet-400 whitespace-nowrap" aria-current="page">
              Privacy
            </span>
          </nav>

          <div className="flex items-center flex-shrink-0 gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className={`flex items-center justify-center flex-shrink-0 w-9 h-9 rounded-xl border mv-btn-press ${focusRing} ${
                isDark
                  ? "border-white/10 bg-white/5 hover:bg-white/10 text-amber-400"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm"
              }`}
            >
              {isDark ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
            </button>

            <Link
              to="/login"
              className={`hidden sm:inline-flex items-center flex-shrink-0 h-9 px-3.5 text-sm font-medium rounded-xl whitespace-nowrap transition-colors ${focusRing} ${
                isDark
                  ? "text-slate-200 hover:text-white hover:bg-white/10"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-200/70"
              }`}
            >
              Sign In
            </Link>

            <Link
              to="/login?mode=signup"
              className={`inline-flex items-center flex-shrink-0 gap-1.5 h-9 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-white whitespace-nowrap rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:brightness-110 shadow-md shadow-violet-600/25 mv-btn-press ${focusRing}`}
            >
              <span>Sign Up</span>
              <ArrowRightIcon className="hidden w-3.5 h-3.5 sm:inline" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="privacy-mobile-menu"
              className={`md:hidden flex items-center justify-center flex-shrink-0 w-9 h-9 rounded-xl border mv-btn-press ${focusRing} ${
                isDark
                  ? "border-white/10 bg-white/5 hover:bg-white/10 text-slate-100"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-800 shadow-sm"
              }`}
            >
              {mobileMenuOpen ? <XIcon className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-x-0 bottom-0 top-16 z-40 bg-black/45 backdrop-blur-[2px] md:hidden mv-fade-in"
            />
            <nav
              id="privacy-mobile-menu"
              aria-label="Mobile navigation"
              className={`absolute inset-x-0 top-16 z-50 border-b shadow-2xl backdrop-blur-xl md:hidden mv-slide-down ${
                isDark
                  ? "bg-[#090e1c]/95 border-white/10"
                  : "bg-white/95 border-slate-200"
              }`}
            >
              <div className="max-w-6xl px-4 py-4 mx-auto space-y-1">
                {[
                  { to: "/", label: "Home" },
                  { to: "/#features", label: "Features" },
                  { to: "/#how-it-works", label: "How it Works" },
                  { to: "/#faq", label: "FAQ" },
                ].map((link) => (
                  <Link
                    key={link.to}
                    to={link.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`block px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors ${
                      isDark
                        ? "text-slate-200 hover:bg-white/10"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {link.label}
                  </Link>
                ))}
                <div className="flex flex-col gap-2 pt-3 mt-2 border-t border-current/10">
                  <Link
                    to="/login"
                    onClick={() => setMobileMenuOpen(false)}
                    className={`inline-flex items-center justify-center h-11 text-sm font-semibold rounded-xl border transition-colors ${
                      isDark
                        ? "border-white/15 bg-white/5 text-white hover:bg-white/10"
                        : "border-slate-300 bg-white text-slate-900 hover:bg-slate-50"
                    }`}
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/login?mode=signup"
                    onClick={() => setMobileMenuOpen(false)}
                    className="inline-flex items-center justify-center gap-2 h-11 text-sm font-semibold text-white rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] shadow-md shadow-violet-600/25"
                  >
                    Create Free Account
                    <ArrowRightIcon className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            </nav>
          </>
        )}
      </header>

      <main className="relative flex-1 w-full max-w-6xl px-4 py-10 mx-auto sm:px-6 sm:py-14 lg:py-16">
        <div className="mb-8">
          <Link
            to="/"
            className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${mutedText} hover:text-violet-400 ${focusRing}`}
          >
            <ArrowLeftIcon className="w-4 h-4" />
            <span>Back to home</span>
          </Link>
        </div>

        {/* Hero / Header */}
        <header className="max-w-3xl mb-10 space-y-4">
          <div
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-xs font-semibold border rounded-full ${
              isDark
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-emerald-50 border-emerald-200 text-emerald-700"
            }`}
          >
            <ShieldCheckIcon className="w-3.5 h-3.5" />
            <span>Last updated: {PRIVACY_META.lastUpdated}</span>
          </div>

          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            Privacy{" "}
            <span className="text-transparent bg-gradient-to-r from-[#a78bfa] via-[#6366f1] to-[#3b82f6] bg-clip-text">
              Policy
            </span>
          </h1>

          <p className={`text-sm leading-relaxed sm:text-base ${mutedText}`}>
            {PRIVACY_META.intro}
          </p>
        </header>

        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Table of Contents (Sticky on desktop, card on mobile) */}
          <aside className="lg:col-span-4 xl:col-span-3">
            <nav
              aria-label="Table of contents"
              className={`p-5 rounded-2xl border lg:sticky lg:top-24 ${glassCard}`}
            >
              <h2
                className={`mb-3 text-xs font-semibold tracking-wider uppercase ${
                  isDark ? "text-slate-200" : "text-slate-900"
                }`}
              >
                Table of contents
              </h2>
              <ol className="space-y-2 text-sm">
                {PRIVACY_SECTIONS.map((section, idx) => (
                  <li key={section.id}>
                    <a
                      href={`#${section.id}`}
                      className={`inline-flex items-baseline gap-2 transition-colors ${mutedText} hover:text-violet-400 ${focusRing}`}
                    >
                      <span className="font-mono text-xs text-violet-400">
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span>{section.title}</span>
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          </aside>

          {/* Policy Content */}
          <article className="space-y-6 lg:col-span-8 xl:col-span-9 min-w-0">
            {PRIVACY_SECTIONS.map((section, idx) => (
              <section
                key={section.id}
                id={section.id}
                aria-labelledby={`${section.id}-heading`}
                className={`p-5 sm:p-8 rounded-2xl border scroll-mt-24 ${glassCard}`}
              >
                <div className="flex items-baseline gap-3 mb-4">
                  <span className="font-mono text-xs font-bold tracking-widest uppercase text-violet-400">
                    {String(idx + 1).padStart(2, "0")}
                  </span>
                  <h2
                    id={`${section.id}-heading`}
                    className="text-xl font-bold tracking-tight sm:text-2xl"
                  >
                    {section.title}
                  </h2>
                </div>

                <div className={`space-y-4 text-sm leading-relaxed sm:text-[15px] ${bodyText}`}>
                  {section.blocks.map((block, bIdx) => {
                    if (block.type === "p") {
                      return <p key={bIdx}>{block.text}</p>;
                    }

                    if (block.type === "ul") {
                      return (
                        <ul key={bIdx} className="pl-5 space-y-2 list-disc marker:text-violet-400">
                          {block.items.map((item) => (
                            <li key={item}>{item}</li>
                          ))}
                        </ul>
                      );
                    }

                    if (block.type === "table") {
                      return (
                        <div
                          key={bIdx}
                          className={`overflow-x-auto rounded-xl border ${
                            isDark ? "border-white/10" : "border-slate-200"
                          }`}
                        >
                          <table className="w-full text-xs text-left border-collapse sm:text-sm min-w-[540px]">
                            <thead
                              className={
                                isDark
                                  ? "bg-white/[0.04] text-slate-200"
                                  : "bg-slate-100 text-slate-900"
                              }
                            >
                              <tr>
                                {block.headers.map((header) => (
                                  <th
                                    key={header}
                                    scope="col"
                                    className="px-4 py-3 font-semibold border-b border-current/10"
                                  >
                                    {header}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-current/10">
                              {block.rows.map((row, rIdx) => (
                                <tr
                                  key={rIdx}
                                  className={
                                    isDark ? "hover:bg-white/[0.02]" : "hover:bg-slate-50/80"
                                  }
                                >
                                  {row.map((cell, cIdx) => (
                                    <td
                                      key={cIdx}
                                      className={`px-4 py-3 align-top leading-relaxed ${
                                        cIdx === 0
                                          ? isDark
                                            ? "font-semibold text-slate-100 whitespace-nowrap"
                                            : "font-semibold text-slate-900 whitespace-nowrap"
                                          : ""
                                      }`}
                                    >
                                      {cell}
                                    </td>
                                  ))}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      );
                    }

                    if (block.type === "callout") {
                      return (
                        <div
                          key={bIdx}
                          className={`flex gap-3 p-4 rounded-xl border ${
                            isDark
                              ? "bg-amber-500/10 border-amber-500/30 text-amber-200"
                              : "bg-amber-50 border-amber-200 text-amber-900"
                          }`}
                        >
                          <InfoIcon className="flex-shrink-0 w-5 h-5 mt-0.5 text-amber-400" />
                          <div className="space-y-1 text-xs leading-relaxed sm:text-sm">
                            <p className="font-semibold">{block.title}</p>
                            <p>{block.text}</p>
                          </div>
                        </div>
                      );
                    }

                    if (block.type === "contact") {
                      return (
                        <p key={bIdx}>
                          {block.prefix}
                          {hasRealEmail ? (
                            <a
                              href={`mailto:${block.email}`}
                              className={`font-semibold text-violet-400 underline underline-offset-2 hover:text-violet-300 ${focusRing}`}
                            >
                              {block.email}
                            </a>
                          ) : (
                            <strong
                              className={`px-1.5 py-0.5 rounded font-mono text-xs sm:text-sm ${
                                isDark
                                  ? "bg-white/10 text-violet-300"
                                  : "bg-violet-50 text-violet-700"
                              }`}
                            >
                              {block.email}
                            </strong>
                          )}
                        </p>
                      );
                    }

                    return null;
                  })}
                </div>
              </section>
            ))}
          </article>
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}

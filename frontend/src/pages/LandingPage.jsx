import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ArchiveIcon,
  ArrowRightIcon,
  CheckCircle2Icon,
  ChevronDownIcon,
  FileTextIcon,
  FolderKanbanIcon,
  ImageIcon,
  KeyRoundIcon,
  LockIcon,
  MailCheckIcon,
  MailIcon,
  MenuIcon,
  MessageSquareIcon,
  MicIcon,
  MoonIcon,
  DownloadIcon,
  SearchIcon,
  ShieldCheckIcon,
  SparklesIcon,
  SunIcon,
  Trash2Icon,
  WandSparklesIcon,
  XIcon,
  ClockIcon,
} from "lucide-react";
import { useTheme } from "../lib/themeContext";
import { SITE_URL, useDocumentSeo } from "../lib/seo";
import SiteFooter from "../components/SiteFooter";
import ContactForm from "../components/ContactForm";
import { SITE_INFO, isValidEmailPlaceholderResolved } from "../data/privacyContent";
import {
  AI_TYPING_DEMO,
  LANDING_BENTO_FEATURES,
  LANDING_FAQ,
  LANDING_META,
  LANDING_SECURITY,
  LANDING_SHOWCASES,
  LANDING_STEPS,
} from "../data/landingContent";

const BENTO_ICONS = {
  "markdown-editor": FileTextIcon,
  "voice-to-note": MicIcon,
  "ai-summaries": SparklesIcon,
  "grammar-and-titles": WandSparklesIcon,
  "fuzzy-search": SearchIcon,
  "image-attachments": ImageIcon,
  "archive-trash": ArchiveIcon,
};

const STEP_ICONS = [FileTextIcon, FolderKanbanIcon, SearchIcon];

const SECURITY_ICONS = [
  MailCheckIcon,
  KeyRoundIcon,
  LockIcon,
  ShieldCheckIcon,
  DownloadIcon,
  ClockIcon,
];

const useReducedMotion = () => {
  const [reduced, setReduced] = useState(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(prefers-reduced-motion: reduce)").matches
      : false
  );

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e) => setReduced(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  return reduced;
};

function Reveal({ children, className = "", delay = 0 }) {
  const ref = useRef(null);
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(reduced);

  useEffect(() => {
    if (reduced || visible) return undefined;
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.12, rootMargin: "0px 0px -40px 0px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced, visible]);

  return (
    <div
      ref={ref}
      style={delay ? { transitionDelay: `${delay}ms` } : undefined}
      className={`lp-reveal ${visible ? "is-visible" : ""} ${className}`}
    >
      {children}
    </div>
  );
}

function AiTypingDemo({ isDark }) {
  const fullText = AI_TYPING_DEMO.summaryLines.join("\n");
  const reduced = useReducedMotion();
  const containerRef = useRef(null);
  const [started, setStarted] = useState(reduced);
  const [charCount, setCharCount] = useState(reduced ? fullText.length : 0);

  useEffect(() => {
    if (reduced || started) return undefined;
    const el = containerRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setStarted(true);
      return undefined;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setStarted(true);
          observer.disconnect();
        }
      },
      { threshold: 0.35 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [reduced, started]);

  useEffect(() => {
    if (!started || reduced) return undefined;
    if (charCount >= fullText.length) return undefined;

    const timer = window.setTimeout(() => {
      setCharCount((prev) => Math.min(fullText.length, prev + 3));
    }, 26);
    return () => window.clearTimeout(timer);
  }, [started, reduced, charCount, fullText.length]);

  const displayed = reduced ? fullText : fullText.slice(0, charCount);
  const isTyping = !reduced && started && charCount < fullText.length;

  return (
    <div
      ref={containerRef}
      className={`mt-4 rounded-xl border p-3.5 text-xs leading-relaxed font-mono ${
        isDark
          ? "bg-[#060913]/80 border-violet-500/25 text-slate-200"
          : "bg-slate-50 border-violet-200 text-slate-800"
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 pb-2 mb-2 border-b border-current/10 font-sans text-[11px]">
        <span className="inline-flex items-center gap-1.5 font-semibold text-violet-400 whitespace-nowrap">
          <SparklesIcon className="w-3.5 h-3.5" />
          AI Summary
        </span>
        <span className="text-[10px] sm:text-[11px] text-slate-500">
          {AI_TYPING_DEMO.sourceLabel}
        </span>
      </div>
      <div className="whitespace-pre-line break-words min-h-[4.6rem]">
        {displayed}
        {isTyping && <span className="lp-cursor text-violet-400" aria-hidden="true" />}
      </div>
    </div>
  );
}

export default function LandingPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  const reduced = useReducedMotion();
  const location = useLocation();
  const [openFaq, setOpenFaq] = useState(0);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [scrollY, setScrollY] = useState(0);
  const [isDesktop, setIsDesktop] = useState(() =>
    typeof window !== "undefined" && window.matchMedia
      ? window.matchMedia("(min-width: 1024px)").matches
      : true
  );

  // Refs for 60fps zero-rerender magnetic 3D tilt, specular glare & chip parallax
  const heroStageRef = useRef(null);
  const heroFrameRef = useRef(null);
  const heroGlareRef = useRef(null);
  const heroAuraRef = useRef(null);
  const chipRef0 = useRef(null);
  const chipRef1 = useRef(null);
  const chipRef2 = useRef(null);
  const tiltRef = useRef({
    rafId: null,
    hovering: false,
    progress: 0,
    curRx: 0,
    curRy: 0,
    curScale: 1,
    curTy: 0,
    curNx: 0,
    curNy: 0,
    curGx: 50,
    curGy: 50,
    curGo: 0,
    tgtRx: 0,
    tgtRy: 0,
    tgtScale: 1,
    tgtTy: 0,
    tgtNx: 0,
    tgtNy: 0,
    tgtGx: 50,
    tgtGy: 50,
    tgtGo: 0,
  });

  useEffect(() => {
    if (typeof window === "undefined" || !window.matchMedia) return undefined;
    const mq = window.matchMedia("(min-width: 1024px)");
    const onChange = (e) => setIsDesktop(e.matches);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen]);

  useDocumentSeo({
    title: LANDING_META.title,
    description: LANDING_META.description,
    robots: "index, follow",
    canonical: `${SITE_URL}/`,
  });

  useEffect(() => {
    if (!location.hash) return;
    const targetId = location.hash.slice(1);
    const scrollToTarget = () => {
      const target = document.getElementById(targetId);
      if (target) {
        target.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "start" });
      }
    };
    const timer = window.setTimeout(scrollToTarget, 60);
    return () => window.clearTimeout(timer);
  }, [location.hash, reduced]);

  const applyTiltFrame = useRef(() => {});
  useEffect(() => {
    const startLoop = () => {
      const s = tiltRef.current;
      if (s.rafId !== null) return;

      const step = () => {
        const lerp = 0.12;
        s.curRx += (s.tgtRx - s.curRx) * lerp;
        s.curRy += (s.tgtRy - s.curRy) * lerp;
        s.curScale += (s.tgtScale - s.curScale) * lerp;
        s.curTy += (s.tgtTy - s.curTy) * lerp;
        s.curNx += (s.tgtNx - s.curNx) * lerp;
        s.curNy += (s.tgtNy - s.curNy) * lerp;
        s.curGx += (s.tgtGx - s.curGx) * lerp;
        s.curGy += (s.tgtGy - s.curGy) * lerp;
        s.curGo += (s.tgtGo - s.curGo) * lerp;

        if (heroFrameRef.current) {
          heroFrameRef.current.style.transform =
            reduced || !isDesktop
              ? "none"
              : `perspective(1200px) rotateX(${s.curRx.toFixed(3)}deg) rotateY(${s.curRy.toFixed(3)}deg) translate3d(0, ${s.curTy.toFixed(2)}px, 0) scale(${s.curScale.toFixed(4)})`;
        }

        if (heroGlareRef.current) {
          heroGlareRef.current.style.opacity = reduced || !isDesktop ? "0" : s.curGo.toFixed(3);
          heroGlareRef.current.style.background = `radial-gradient(620px circle at ${s.curGx.toFixed(1)}% ${s.curGy.toFixed(1)}%, rgba(167,139,250,0.22), rgba(59,130,246,0.10) 32%, transparent 65%)`;
        }

        if (heroAuraRef.current) {
          heroAuraRef.current.style.transform =
            reduced || !isDesktop
              ? "none"
              : `translate3d(${(-s.curNx * 28).toFixed(1)}px, ${(-s.curNy * 20).toFixed(1)}px, 0)`;
        }

        const chipElements = [chipRef0.current, chipRef1.current, chipRef2.current];
        const depths = [26, -32, 20];
        chipElements.forEach((el, idx) => {
          if (!el) return;
          const d = depths[idx] || 20;
          el.style.transform =
            reduced || !isDesktop
              ? "none"
              : `translate3d(${(s.curNx * d).toFixed(1)}px, ${(s.curNy * d).toFixed(1)}px, 0)`;
        });

        const settled =
          Math.abs(s.tgtRx - s.curRx) < 0.01 &&
          Math.abs(s.tgtRy - s.curRy) < 0.01 &&
          Math.abs(s.tgtScale - s.curScale) < 0.0005 &&
          Math.abs(s.tgtTy - s.curTy) < 0.05 &&
          Math.abs(s.tgtNx - s.curNx) < 0.002 &&
          Math.abs(s.tgtNy - s.curNy) < 0.002 &&
          Math.abs(s.tgtGo - s.curGo) < 0.005;

        if (settled) {
          s.rafId = null;
        } else {
          s.rafId = window.requestAnimationFrame(step);
        }
      };

      s.rafId = window.requestAnimationFrame(step);
    };

    applyTiltFrame.current = startLoop;

    const s = tiltRef.current;
    const p = Math.min(1, scrollY / 420);
    s.progress = p;
    if (!s.hovering) {
      s.tgtRx = 5.5 * (1 - p);
      s.tgtRy = -2.2 * (1 - p);
      s.tgtScale = 0.985 + p * 0.015;
      s.tgtTy = -p * 18;
      s.tgtNx = 0;
      s.tgtNy = 0;
      s.tgtGo = 0;
      startLoop();
    }

    return () => {
      if (s.rafId !== null) {
        window.cancelAnimationFrame(s.rafId);
        s.rafId = null;
      }
    };
  }, [scrollY, isDesktop, reduced]);

  useEffect(() => {
    if (reduced) return undefined;
    let rafId = null;

    const handleScroll = () => {
      if (rafId !== null) return;
      rafId = window.requestAnimationFrame(() => {
        setScrollY(Math.min(600, window.scrollY || 0));
        rafId = null;
      });
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", handleScroll);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [reduced]);

  const handleHeroPointerMove = (e) => {
    if (reduced || !isDesktop || e.pointerType !== "mouse") return;
    const stage = heroStageRef.current;
    if (!stage) return;

    const rect = stage.getBoundingClientRect();
    const nx = Math.max(-0.5, Math.min(0.5, (e.clientX - rect.left) / rect.width - 0.5));
    const ny = Math.max(-0.5, Math.min(0.5, (e.clientY - rect.top) / rect.height - 0.5));

    const s = tiltRef.current;
    s.hovering = true;
    // Tactile 3D tilt following cursor direction + soft lift + specular spotlight
    s.tgtRx = -ny * 11;
    s.tgtRy = nx * 13;
    s.tgtScale = 1.015;
    s.tgtTy = -s.progress * 10;
    s.tgtNx = nx;
    s.tgtNy = ny;
    s.tgtGx = (nx + 0.5) * 100;
    s.tgtGy = (ny + 0.5) * 100;
    s.tgtGo = 1;
    applyTiltFrame.current();
  };

  const handleHeroPointerLeave = () => {
    const s = tiltRef.current;
    s.hovering = false;
    const p = s.progress;
    s.tgtRx = 5.5 * (1 - p);
    s.tgtRy = -2.2 * (1 - p);
    s.tgtScale = 0.985 + p * 0.015;
    s.tgtTy = -p * 18;
    s.tgtNx = 0;
    s.tgtNy = 0;
    s.tgtGo = 0;
    applyTiltFrame.current();
  };

  const glassCard = isDark
    ? "bg-[#0d1424]/75 border-white/10 backdrop-blur-xl shadow-xl shadow-black/25"
    : "bg-white/85 border-slate-200/90 backdrop-blur-xl shadow-sm shadow-slate-300/35";

  const mutedText = isDark ? "text-slate-400" : "text-slate-600";

  return (
    <div
      className={`relative min-h-[100dvh] flex flex-col transition-colors duration-200 overflow-x-clip ${
        isDark ? "lp-bg-dark text-slate-100" : "lp-bg-light text-slate-900"
      }`}
    >
      {/* Subtle architectural grid overlay */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute inset-x-0 top-0 h-[920px] [mask-image:linear-gradient(to_bottom,black,transparent)] ${
          isDark ? "lp-grid-dark" : "lp-grid-light"
        }`}
      />

      {/* 1. Sticky Navbar */}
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
            className="flex items-center gap-2 sm:gap-2.5 flex-shrink-0 whitespace-nowrap"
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
            <a href="#features" className="transition-colors whitespace-nowrap hover:text-violet-400">
              Features
            </a>
            <a href="#showcase" className="transition-colors whitespace-nowrap hover:text-violet-400">
              Showcase
            </a>
            <a href="#how-it-works" className="transition-colors whitespace-nowrap hover:text-violet-400">
              How it Works
            </a>
            <a href="#security" className="transition-colors whitespace-nowrap hover:text-violet-400">
              Security
            </a>
            <a href="#faq" className="transition-colors whitespace-nowrap hover:text-violet-400">
              FAQ
            </a>
            <a href="#contact" className="transition-colors whitespace-nowrap hover:text-violet-400">
              Contact
            </a>
          </nav>

          <div className="flex items-center flex-shrink-0 gap-1.5 sm:gap-2.5">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
              className={`flex items-center justify-center flex-shrink-0 w-9 h-9 rounded-xl border mv-btn-press ${
                isDark
                  ? "border-white/10 bg-white/5 hover:bg-white/10 text-amber-400"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm"
              }`}
            >
              {isDark ? <SunIcon className="w-4 h-4" /> : <MoonIcon className="w-4 h-4" />}
            </button>

            <Link
              to="/login"
              className={`hidden sm:inline-flex items-center flex-shrink-0 h-9 px-3.5 text-sm font-medium rounded-xl whitespace-nowrap transition-colors ${
                isDark
                  ? "text-slate-200 hover:text-white hover:bg-white/10"
                  : "text-slate-700 hover:text-slate-950 hover:bg-slate-200/70"
              }`}
            >
              Sign In
            </Link>

            <Link
              to="/login?mode=signup"
              className="inline-flex items-center flex-shrink-0 gap-1.5 h-9 px-3 sm:px-4 text-xs sm:text-sm font-semibold text-white whitespace-nowrap rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:brightness-110 shadow-md shadow-violet-600/25 mv-btn-press"
            >
              <span>Sign Up</span>
              <ArrowRightIcon className="hidden w-3.5 h-3.5 sm:inline" />
            </Link>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              aria-controls="landing-mobile-menu"
              className={`md:hidden flex items-center justify-center flex-shrink-0 w-9 h-9 rounded-xl border mv-btn-press ${
                isDark
                  ? "border-white/10 bg-white/5 hover:bg-white/10 text-slate-100"
                  : "border-slate-200 bg-white hover:bg-slate-50 text-slate-800 shadow-sm"
              }`}
            >
              {mobileMenuOpen ? <XIcon className="w-5 h-5" /> : <MenuIcon className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation Drawer */}
        {mobileMenuOpen && (
          <>
            <div
              aria-hidden="true"
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-x-0 bottom-0 top-16 z-40 bg-black/45 backdrop-blur-[2px] md:hidden mv-fade-in"
            />
            <nav
              id="landing-mobile-menu"
              aria-label="Mobile navigation"
              className={`absolute inset-x-0 top-16 z-50 border-b shadow-2xl backdrop-blur-xl md:hidden mv-slide-down ${
                isDark
                  ? "bg-[#090e1c]/95 border-white/10"
                  : "bg-white/95 border-slate-200"
              }`}
            >
              <div className="px-4 py-4 mx-auto space-y-1 max-w-6xl">
                {[
                  { href: "#features", label: "Features" },
                  { href: "#showcase", label: "Showcase" },
                  { href: "#how-it-works", label: "How it Works" },
                  { href: "#security", label: "Security" },
                  { href: "#faq", label: "FAQ" },
                  { href: "#contact", label: "Contact" },
                ].map((link) => (
                  <a
                    key={link.href}
                    href={link.href}
                    onClick={() => setMobileMenuOpen(false)}
                    className={`block px-3.5 py-2.5 text-sm font-medium rounded-xl transition-colors ${
                      isDark
                        ? "text-slate-200 hover:bg-white/10"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    {link.label}
                  </a>
                ))}
                <div className="pt-3 mt-2 border-t border-current/10 flex flex-col gap-2">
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

      <main className="relative flex-1">
        {/* 2. Hero Section */}
        <section className="max-w-6xl px-4 pt-9 pb-12 mx-auto sm:px-6 sm:pt-20 sm:pb-24">
          <div className="max-w-3xl mx-auto space-y-5 text-center sm:space-y-6 mv-fade-up">
            <div
              className={`inline-flex items-center gap-2 px-3 py-1.5 text-[11px] sm:text-xs font-semibold border rounded-full ${
                isDark
                  ? "bg-violet-500/10 border-violet-500/30 text-violet-300"
                  : "bg-violet-50 border-violet-200 text-violet-700"
              }`}
            >
              <SparklesIcon className="flex-shrink-0 w-3.5 h-3.5" />
              <span>{LANDING_META.eyebrow}</span>
            </div>

            <h1 className="text-[2rem] font-extrabold tracking-tight leading-[1.1] sm:text-5xl lg:text-[4.25rem]">
              Your second brain,{" "}
              <span className="text-transparent bg-gradient-to-r from-[#a78bfa] via-[#6366f1] to-[#3b82f6] bg-clip-text">
                built like a vault.
              </span>
            </h1>

            <p className={`max-w-2xl mx-auto text-sm leading-relaxed sm:text-lg ${mutedText}`}>
              {LANDING_META.subheadline}
            </p>

            <div className="flex flex-col items-center justify-center gap-2.5 pt-1 sm:gap-3 sm:pt-2 sm:flex-row">
              <Link
                to="/login?mode=signup"
                className="inline-flex items-center justify-center w-full h-11 sm:h-12 gap-2 px-6 sm:px-7 text-sm font-semibold text-white whitespace-nowrap shadow-lg sm:w-auto rounded-2xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:brightness-110 shadow-violet-600/30 mv-btn-press"
              >
                <span>Create Free Account</span>
                <ArrowRightIcon className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className={`inline-flex items-center justify-center w-full sm:w-auto h-11 sm:h-12 px-6 sm:px-7 text-sm font-semibold whitespace-nowrap rounded-2xl border transition-colors ${
                  isDark
                    ? "border-white/15 bg-white/5 text-white hover:bg-white/10"
                    : "border-slate-300 bg-white text-slate-800 hover:bg-slate-50 shadow-sm"
                }`}
              >
                Sign In to Vault
              </Link>
            </div>
          </div>

          {/* Interactive 3D Magnetic Tilt Hero Screenshot + Parallax Feature Chips */}
          <div
            ref={heroStageRef}
            onPointerMove={handleHeroPointerMove}
            onPointerLeave={handleHeroPointerLeave}
            className="relative max-w-5xl mx-auto mt-10 sm:mt-16"
          >
            {/* Dynamic violet-blue aura shifting opposite the cursor tilt */}
            <div
              ref={heroAuraRef}
              aria-hidden="true"
              className="pointer-events-none absolute -inset-4 sm:-inset-8 rounded-[2.5rem] bg-gradient-to-r from-violet-600/25 via-indigo-500/20 to-blue-600/25 blur-3xl opacity-85 will-change-transform"
            />

            {/* Floating Feature Chip 1 (outer parallax wrapper + inner ambient float) */}
            <div
              ref={chipRef0}
              className="hidden xl:block absolute -left-24 top-10 z-20 will-change-transform"
            >
              <div className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border lp-float-a ${glassCard}`}>
                <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-violet-500/20 text-violet-400">
                  <SparklesIcon className="w-4 h-4" />
                </span>
                <div className="text-left">
                  <p className="text-xs font-bold leading-tight">AI Summaries</p>
                  <p className={`text-[11px] leading-tight ${mutedText}`}>Powered by Gemini</p>
                </div>
              </div>
            </div>

            {/* Floating Feature Chip 2 */}
            <div
              ref={chipRef1}
              className="hidden xl:block absolute -right-24 top-28 z-20 will-change-transform"
            >
              <div className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border lp-float-b ${glassCard}`}>
                <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-blue-500/20 text-blue-400">
                  <SearchIcon className="w-4 h-4" />
                </span>
                <div className="text-left">
                  <p className="text-xs font-bold leading-tight">Atlas Search</p>
                  <p className={`text-[11px] leading-tight ${mutedText}`}>Typo-tolerant hits</p>
                </div>
              </div>
            </div>

            {/* Floating Feature Chip 3 */}
            <div
              ref={chipRef2}
              className="hidden xl:block absolute -left-20 bottom-14 z-20 will-change-transform"
            >
              <div className={`flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border lp-float-c ${glassCard}`}>
                <span className="flex items-center justify-center w-8 h-8 rounded-xl bg-emerald-500/20 text-emerald-400">
                  <MicIcon className="w-4 h-4" />
                </span>
                <div className="text-left">
                  <p className="text-xs font-bold leading-tight">Voice-to-Note</p>
                  <p className={`text-[11px] leading-tight ${mutedText}`}>Record &amp; transcribe</p>
                </div>
              </div>
            </div>

            {/* Browser-framed screenshot with spring-damped 3D tilt & specular glare */}
            <div
              ref={heroFrameRef}
              style={{ transformOrigin: "center center" }}
              className={`relative z-10 overflow-hidden rounded-2xl sm:rounded-3xl border shadow-2xl will-change-transform ${
                isDark
                  ? "border-white/15 bg-[#0b1120] shadow-black/70 hover:border-violet-400/40"
                  : "border-slate-300/80 bg-slate-900 shadow-slate-500/25 hover:border-violet-400/50"
              }`}
            >
              {/* Specular cursor-tracking spotlight glare */}
              <div
                ref={heroGlareRef}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 z-20 opacity-0 mix-blend-screen"
              />
              <div className="flex items-center justify-between gap-2 px-3 py-2 sm:px-4 sm:py-2.5 border-b border-white/10 bg-[#0b1120]">
                <div className="flex items-center flex-shrink-0 gap-1.5" aria-hidden="true">
                  <span className="w-2 h-2 rounded-full sm:w-2.5 sm:h-2.5 bg-rose-500/80" />
                  <span className="w-2 h-2 rounded-full sm:w-2.5 sm:h-2.5 bg-amber-400/80" />
                  <span className="w-2 h-2 rounded-full sm:w-2.5 sm:h-2.5 bg-emerald-400/80" />
                </div>
                <span className="px-2.5 sm:px-3 py-0.5 text-[10px] sm:text-[11px] font-medium truncate rounded-full bg-white/5 text-slate-400 border border-white/10">
                  mindvault-0kwn.onrender.com
                </span>
                <span className="hidden w-10 sm:block" aria-hidden="true" />
              </div>
              <img
                src="/screenshots/dashboard.webp"
                alt="MindVault redesigned dark-theme dashboard displaying the floating pill navbar, unified search bar with Smart AI Search pill, Sort/Tags/Filter controls, and Masonry note cards with tags, AI summaries, and editorial cover images"
                width="1920"
                height="1200"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                draggable="false"
                className="block w-full h-auto select-none"
              />
            </div>

            {/* Compact mobile & tablet feature chip row */}
            <div className="flex flex-wrap justify-center gap-2 mt-5 xl:hidden">
              {["Ask Your Notes", "Smart AI Search", "Atlas Search"].map((label) => (
                <span
                  key={label}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded-full border ${
                    isDark
                      ? "border-white/10 bg-white/5 text-slate-300"
                      : "border-slate-200 bg-white text-slate-700"
                  }`}
                >
                  <SparklesIcon className="w-3 h-3 text-violet-400" />
                  {label}
                </span>
              ))}
            </div>
          </div>
        </section>

        {/* 3. Feature Bento Grid */}
        <section
          id="features"
          aria-labelledby="features-heading"
          className="max-w-6xl px-4 py-12 mx-auto sm:px-6 sm:py-24 scroll-mt-16"
        >
          <Reveal className="max-w-2xl mx-auto mb-9 text-center sm:mb-12">
            <p className="mb-2 text-xs font-semibold tracking-widest uppercase text-violet-400">
              Built for focus
            </p>
            <h2
              id="features-heading"
              className="text-2xl font-extrabold tracking-tight sm:text-4xl"
            >
              Everything your notes need, nothing they don&apos;t
            </h2>
            <p className={`mt-3 text-sm sm:text-base ${mutedText}`}>
              Capture in text or voice, polish with Gemini AI, organize cleanly, and retrieve anything fast.
            </p>
          </Reveal>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-12 sm:gap-5">
            {LANDING_BENTO_FEATURES.map((feature, idx) => {
              const Icon = BENTO_ICONS[feature.id] || SparklesIcon;
              const colSpan =
                feature.size === "wide"
                  ? "lg:col-span-7"
                  : feature.size === "medium"
                    ? "lg:col-span-5"
                    : feature.size === "half"
                      ? "lg:col-span-6"
                      : "lg:col-span-4";

              return (
                <Reveal key={feature.id} delay={idx * 45} className={colSpan}>
                  <article
                    className={`h-full p-5 sm:p-6 rounded-2xl sm:rounded-3xl border lp-card-glow flex flex-col min-w-0 ${glassCard}`}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                      <span className="flex items-center justify-center flex-shrink-0 w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-[#7c3aed]/25 to-[#2563eb]/25 ring-1 ring-violet-500/30 text-violet-400">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span
                        className={`px-2.5 py-1 text-[11px] font-semibold rounded-full border whitespace-nowrap ${
                          isDark
                            ? "bg-white/5 border-white/10 text-slate-300"
                            : "bg-violet-50 border-violet-200/80 text-violet-700"
                        }`}
                      >
                        {feature.badge}
                      </span>
                    </div>

                    <h3 className="text-lg font-bold tracking-tight">{feature.title}</h3>
                    <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                      {feature.description}
                    </p>

                    {feature.hasTypingDemo && <AiTypingDemo isDark={isDark} />}

                    {feature.id === "grammar-and-titles" && (
                      <div
                        className={`mt-4 rounded-xl border p-3.5 space-y-2 text-xs font-mono ${
                          isDark
                            ? "bg-[#060913]/80 border-blue-500/25 text-slate-200"
                            : "bg-slate-50 border-blue-200 text-slate-800"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 pb-2 border-b border-current/10 font-sans text-[11px]">
                          <span className="inline-flex items-center gap-1.5 font-semibold text-blue-400">
                            <WandSparklesIcon className="w-3.5 h-3.5" />
                            Grammar &amp; Title Polish
                          </span>
                          <span
                            className={`px-2 py-0.5 rounded-md border ${
                              isDark
                                ? "border-white/10 bg-white/5 text-slate-400"
                                : "border-slate-200 bg-white text-slate-500"
                            }`}
                          >
                            Undo
                          </span>
                        </div>
                        <p className="break-words line-through text-rose-400/80">
                          meeting note for q1 releas planing
                        </p>
                        <p className="break-words text-emerald-400">
                          Q1 Release Planning — Meeting Notes
                        </p>
                      </div>
                    )}

                    {feature.id === "archive-trash" && (
                      <div className="flex items-center gap-2 pt-4 mt-auto text-xs">
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-indigo-500/15 text-indigo-400 font-medium">
                          <ArchiveIcon className="w-3.5 h-3.5" />
                          Archive
                        </span>
                        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-500/15 text-rose-400 font-medium">
                          <Trash2Icon className="w-3.5 h-3.5" />
                          Recycle Bin
                        </span>
                      </div>
                    )}
                  </article>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* 4. Alternating Screenshot Showcases */}
        <section
          id="showcase"
          aria-labelledby="showcase-heading"
          className="max-w-6xl px-4 py-12 mx-auto space-y-14 sm:px-6 sm:py-24 sm:space-y-24 lg:space-y-28 scroll-mt-16"
        >
          <Reveal className="max-w-2xl mx-auto text-center">
            <p className="mb-2 text-xs font-semibold tracking-widest uppercase text-blue-400">
              Inside MindVault
            </p>
            <h2
              id="showcase-heading"
              className="text-2xl font-extrabold tracking-tight sm:text-4xl"
            >
              Real screens from the workspace
            </h2>
          </Reveal>

          {LANDING_SHOWCASES.map((item, idx) => {
            const reverse = idx % 2 === 1;
            return (
              <div
                key={item.id}
                className="grid items-center grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12"
              >
                <Reveal
                  className={`space-y-4 ${
                    item.portrait ? "lg:col-span-6" : "lg:col-span-5"
                  } ${reverse ? "lg:order-2" : "lg:order-1"}`}
                >
                  <span
                    className={`inline-flex items-center px-3 py-1 text-xs font-semibold rounded-full border ${
                      isDark
                        ? "bg-violet-500/10 border-violet-500/30 text-violet-300"
                        : "bg-violet-50 border-violet-200 text-violet-700"
                    }`}
                  >
                    {item.eyebrow}
                  </span>
                  <h3 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
                    {item.title}
                  </h3>
                  <p className={`text-sm sm:text-base leading-relaxed ${mutedText}`}>
                    {item.description}
                  </p>
                  <ul className="pt-2 space-y-2.5 text-sm">
                    {item.bullets.map((bullet) => (
                      <li key={bullet} className="flex items-start gap-2.5">
                        <CheckCircle2Icon className="flex-shrink-0 w-4 h-4 mt-0.5 text-violet-400" />
                        <span className={isDark ? "text-slate-300" : "text-slate-700"}>
                          {bullet}
                        </span>
                      </li>
                    ))}
                  </ul>
                </Reveal>

                <Reveal
                  delay={80}
                  className={`flex justify-center ${
                    item.portrait ? "lg:col-span-6" : "lg:col-span-7"
                  } ${reverse ? "lg:order-1" : "lg:order-2"}`}
                >
                  {item.portrait ? (
                    <div className="relative w-full max-w-[260px] sm:max-w-[300px]">
                      <div
                        aria-hidden="true"
                        className="absolute -inset-4 rounded-[3rem] bg-gradient-to-tr from-violet-600/25 to-blue-600/25 blur-2xl"
                      />
                      <div className="relative p-2.5 rounded-[2.6rem] border border-white/15 bg-[#0b1120] shadow-2xl shadow-black/50 lp-card-glow">
                        <div className="w-20 h-4 mx-auto mb-2 rounded-full bg-white/10" aria-hidden="true" />
                        <img
                          src={item.image}
                          alt={item.alt}
                          width={item.width}
                          height={item.height}
                          loading="lazy"
                          decoding="async"
                          className="block w-full h-auto rounded-[1.9rem] border border-white/10"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="relative w-full group">
                      <div
                        aria-hidden="true"
                        className="absolute transition-opacity duration-300 opacity-50 -inset-2 rounded-3xl bg-gradient-to-r from-violet-600/20 to-blue-600/20 blur-2xl group-hover:opacity-90"
                      />
                      <div
                        className={`relative overflow-hidden rounded-2xl border shadow-2xl lp-card-glow ${
                          isDark ? "border-white/15 bg-[#0b1120]" : "border-slate-300 bg-slate-900"
                        }`}
                      >
                        <img
                          src={item.image}
                          alt={item.alt}
                          width={item.width}
                          height={item.height}
                          loading="lazy"
                          decoding="async"
                          className="block w-full h-auto"
                        />
                      </div>
                    </div>
                  )}
                </Reveal>
              </div>
            );
          })}
        </section>

        {/* 5. How It Works */}
        <section
          id="how-it-works"
          aria-labelledby="how-heading"
          className="max-w-6xl px-4 py-12 mx-auto sm:px-6 sm:py-24 scroll-mt-16"
        >
          <Reveal className="max-w-2xl mx-auto mb-9 text-center sm:mb-12">
            <p className="mb-2 text-xs font-semibold tracking-widest uppercase text-violet-400">
              Simple workflow
            </p>
            <h2 id="how-heading" className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Capture, organize, find
            </h2>
          </Reveal>

          <div className="relative grid grid-cols-1 gap-5 md:grid-cols-3">
            <div
              aria-hidden="true"
              className="hidden md:block absolute top-11 left-[18%] right-[18%] h-px bg-gradient-to-r from-violet-500/40 via-indigo-500/40 to-blue-500/40"
            />

            {LANDING_STEPS.map((step, idx) => {
              const Icon = STEP_ICONS[idx] || FileTextIcon;
              return (
                <Reveal key={step.number} delay={idx * 70}>
                  <article
                    className={`relative h-full p-6 rounded-3xl border lp-card-glow text-center md:text-left ${glassCard}`}
                  >
                    <div className="flex items-center justify-center gap-3 mb-4 md:justify-start">
                      <span className="flex items-center justify-center w-12 h-12 font-extrabold text-white shadow-md rounded-2xl bg-gradient-to-br from-[#7c3aed] to-[#2563eb] shadow-violet-600/25">
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="font-mono text-xs font-bold tracking-widest uppercase text-violet-400">
                        Step {step.number}
                      </span>
                    </div>
                    <h3 className="text-xl font-bold">{step.title}</h3>
                    <p className={`mt-2 text-sm leading-relaxed ${mutedText}`}>
                      {step.description}
                    </p>
                  </article>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* 6. Privacy & Security */}
        <section
          id="security"
          aria-labelledby="security-heading"
          className="max-w-6xl px-4 py-12 mx-auto sm:px-6 sm:py-24 scroll-mt-16"
        >
          <Reveal
            className={`p-5 sm:p-10 rounded-2xl sm:rounded-[2rem] border ${glassCard}`}
          >
            <div className="max-w-2xl mb-8 sm:mb-10">
              <div className="inline-flex items-center gap-2 mb-3 text-xs font-semibold tracking-widest uppercase text-emerald-400">
                <ShieldCheckIcon className="w-4 h-4" />
                <span>Privacy &amp; Security</span>
              </div>
              <h2
                id="security-heading"
                className="text-2xl font-extrabold tracking-tight sm:text-4xl"
              >
                Built to keep your account and notes protected
              </h2>
              <p className={`mt-3 text-sm sm:text-base ${mutedText}`}>
                Real account protections built directly into MindVault—no buzzwords or empty claims.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 sm:gap-5">
              {LANDING_SECURITY.map((item, idx) => {
                const Icon = SECURITY_ICONS[idx] || ShieldCheckIcon;
                return (
                  <div
                    key={item.title}
                    className={`p-5 rounded-2xl border transition-colors ${
                      isDark
                        ? "bg-white/[0.03] border-white/10 hover:border-emerald-500/35"
                        : "bg-slate-50/90 border-slate-200 hover:border-emerald-400/60"
                    }`}
                  >
                    <Icon className="w-5 h-5 mb-3 text-emerald-400" />
                    <h3 className="text-sm font-bold">{item.title}</h3>
                    <p className={`mt-1.5 text-xs sm:text-sm leading-relaxed ${mutedText}`}>
                      {item.description}
                    </p>
                  </div>
                );
              })}
            </div>
          </Reveal>
        </section>

        {/* 7. FAQ Accordion */}
        <section
          id="faq"
          aria-labelledby="faq-heading"
          className="max-w-3xl px-4 py-12 mx-auto sm:px-6 sm:py-24 scroll-mt-16"
        >
          <Reveal className="mb-8 text-center sm:mb-10">
            <p className="mb-2 text-xs font-semibold tracking-widest uppercase text-violet-400">
              FAQ
            </p>
            <h2 id="faq-heading" className="text-2xl font-extrabold tracking-tight sm:text-4xl">
              Frequently asked questions
            </h2>
          </Reveal>

          <div className="space-y-3">
            {LANDING_FAQ.map((item, idx) => {
              const isOpen = openFaq === idx;
              const panelId = `faq-panel-${idx}`;
              const buttonId = `faq-button-${idx}`;
              return (
                <div
                  key={item.question}
                  className={`rounded-2xl border overflow-hidden ${glassCard}`}
                >
                  <h3>
                    <button
                      id={buttonId}
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      className="flex items-center justify-between w-full gap-4 px-5 py-4 text-sm font-semibold text-left transition-colors sm:px-6 sm:text-base hover:text-violet-400"
                    >
                      <span>{item.question}</span>
                      <ChevronDownIcon
                        className={`flex-shrink-0 w-4 h-4 text-violet-400 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </button>
                  </h3>
                  <div
                    id={panelId}
                    role="region"
                    aria-labelledby={buttonId}
                    data-open={isOpen}
                    className="lp-accordion-content"
                  >
                    <div className="lp-accordion-inner">
                      <p className={`px-5 pb-5 sm:px-6 text-sm leading-relaxed ${mutedText}`}>
                        {item.answer}
                      </p>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* 8. Contact Section */}
        <section
          id="contact"
          aria-labelledby="contact-heading"
          className="max-w-5xl px-4 py-12 mx-auto sm:px-6 sm:py-20 scroll-mt-16"
        >
          <Reveal>
            <div
              className={`grid grid-cols-1 gap-8 p-6 border sm:p-10 rounded-2xl sm:rounded-[2rem] lg:grid-cols-12 lg:gap-10 ${glassCard}`}
            >
              <div className="space-y-4 lg:col-span-5">
                <p className="text-xs font-semibold tracking-widest uppercase text-violet-400">
                  Contact
                </p>
                <h2
                  id="contact-heading"
                  className="text-2xl font-extrabold tracking-tight sm:text-3xl"
                >
                  Have a question? Get in touch.
                </h2>
                <p className={`text-sm leading-relaxed sm:text-base ${mutedText}`}>
                  Whether you have a product query, spotted a bug, or want to suggest a feature, send a quick message and we&apos;ll respond by email.
                </p>

                <div className={`pt-2 space-y-2.5 text-sm ${mutedText}`}>
                  {isValidEmailPlaceholderResolved(SITE_INFO.contactEmail) && (
                    <a
                      href={`mailto:${SITE_INFO.contactEmail}`}
                      className="flex items-center gap-2.5 transition-colors hover:text-violet-400 break-all"
                    >
                      <MailIcon className="flex-shrink-0 w-4 h-4 text-violet-400" />
                      <span>{SITE_INFO.contactEmail}</span>
                    </a>
                  )}
                  <a
                    href={SITE_INFO.feedbackUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-2.5 transition-colors hover:text-violet-400"
                  >
                    <MessageSquareIcon className="flex-shrink-0 w-4 h-4 text-violet-400" />
                    <span>Open Feedback Form (Google Forms)</span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-7">
                <ContactForm />
              </div>
            </div>
          </Reveal>
        </section>

        {/* Final CTA Band */}
        <section className="max-w-5xl px-4 pb-16 mx-auto sm:px-6 sm:pb-24">
          <Reveal>
            <div className="relative overflow-hidden rounded-2xl sm:rounded-[2rem] border border-violet-500/35 bg-gradient-to-br from-[#7c3aed]/20 via-[#4f46e5]/15 to-[#2563eb]/20 p-6 sm:p-14 text-center backdrop-blur-xl">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[480px] h-[240px] rounded-full bg-violet-500/25 blur-3xl"
              />
              <div className="relative space-y-4 sm:space-y-5">
                <h2 className="text-2xl font-extrabold tracking-tight sm:text-4xl">
                  Ready to build your MindVault?
                </h2>
                <p className={`max-w-xl mx-auto text-sm sm:text-base ${mutedText}`}>
                  Create your free account in seconds and start organizing Markdown notes, voice memos, images, and AI summaries in one place.
                </p>
                <div className="flex flex-col items-center justify-center gap-3 pt-2 sm:flex-row">
                  <Link
                    to="/login?mode=signup"
                    className="inline-flex items-center justify-center w-full h-12 gap-2 px-7 text-sm font-semibold text-white shadow-lg sm:w-auto rounded-2xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:brightness-110 shadow-violet-600/30 mv-btn-press"
                  >
                    <span>Create Free Account</span>
                    <ArrowRightIcon className="w-4 h-4" />
                  </Link>
                  <Link
                    to="/login"
                    className={`inline-flex items-center justify-center w-full sm:w-auto h-12 px-7 text-sm font-semibold rounded-2xl border transition-colors ${
                      isDark
                        ? "border-white/20 bg-white/5 text-white hover:bg-white/10"
                        : "border-slate-300 bg-white/90 text-slate-900 hover:bg-white"
                    }`}
                  >
                    Sign In
                  </Link>
                </div>
              </div>
            </div>
          </Reveal>
        </section>
      </main>

      {/* Footer */}
      <SiteFooter />
    </div>
  );
}

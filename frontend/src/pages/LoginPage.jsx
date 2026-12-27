import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  CheckCircle2Icon,
  EyeIcon,
  EyeOffIcon,
  LoaderIcon,
  LockIcon,
  MailIcon,
  MoonIcon,
  RefreshCwIcon,
  SunIcon,
  UserIcon,
} from "lucide-react";
import api from "../lib/axios";
import { useTheme } from "../lib/themeContext";
import { SITE_URL, useDocumentSeo } from "../lib/seo";

const API_BASE = import.meta.env.MODE === "development" ? "http://localhost:5000" : "";

const ERROR_MESSAGES = {
  oauth_failed: "Social sign-in failed. Please try again or use email and password.",
  session_failed: "Could not save your session. Please try signing in again.",
  google_not_configured: "Google sign-in is not configured on this server yet.",
  github_not_configured: "GitHub sign-in is not configured on this server yet.",
  account_deleted: "This account has been permanently deleted after the 5-day grace period.",
};

export default function LoginPage({ setUser }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const initialMode = searchParams.get("mode") === "signup" ? "signup" : "login";

  const [mode, setMode] = useState(initialMode); // "login" | "signup"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [verificationPendingEmail, setVerificationPendingEmail] = useState("");
  const [verificationNotice, setVerificationNotice] = useState("");
  const [resendingVerification, setResendingVerification] = useState(false);
  const [providers, setProviders] = useState({ google: true, github: true, local: true });

  useDocumentSeo({
    title:
      mode === "signup"
        ? "Create Account — MindVault"
        : "Sign In — MindVault",
    description:
      "Sign in or create your free MindVault account to capture notes, record voice memos, summarize with AI, and search instantly.",
    robots: "index, follow",
    canonical: `${SITE_URL}/login`,
  });
  const oauthError = searchParams.get("error");
  const verifiedParam = searchParams.get("verified") === "1";
  const resetParam = searchParams.get("reset") === "1";
  const deletionScheduled = searchParams.get("deletionScheduled");
  const deletionDateText = deletionScheduled
    ? new Date(deletionScheduled).toLocaleDateString("en-US", {
        month: "long",
        day: "numeric",
        year: "numeric",
      })
    : null;

  useEffect(() => {
    api
      .get("/auth/providers")
      .then((res) => {
        if (res.data) setProviders(res.data);
      })
      .catch(() => {
        // Keep defaults enabled if provider probe fails
      });
  }, []);

  const displayedError =
    errorMessage ||
    (oauthError ? ERROR_MESSAGES[oauthError] || "Authentication failed." : "");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setVerificationNotice("");

    const trimmedEmail = email.trim();
    if (mode === "signup" && name.trim().length < 2) {
      setErrorMessage("Name must be at least 2 characters.");
      return;
    }
    if (!trimmedEmail || !password) {
      setErrorMessage("Please enter your email and password.");
      return;
    }
    if (mode === "signup" && password.length < 8) {
      setErrorMessage("Password must be at least 8 characters.");
      return;
    }

    setSubmitting(true);
    try {
      const endpoint = mode === "signup" ? "/auth/signup" : "/auth/login";
      const payload =
        mode === "signup"
          ? { name: name.trim(), email: trimmedEmail, password }
          : { email: trimmedEmail, password };

      const res = await api.post(endpoint, payload);

      // Strict email verification policy: signup returns 201 without creating a session
      if (res.data?.requiresVerification) {
        const targetEmail = res.data.email || trimmedEmail;
        setVerificationPendingEmail(targetEmail);
        setVerificationNotice(
          res.data.message ||
            "Account created! Please check your inbox and verify your email before signing in."
        );
        setPassword("");
        setMode("login");
        if (res.data.emailSent === false) {
          toast.error("Account created, but verification email could not be sent.");
        } else {
          toast.success("Verification email sent! Check your inbox.");
        }
        return;
      }

      setUser(res.data.user);
      sessionStorage.setItem("logged-in-toast", "true");
      if (res.data.deletionCancelled) {
        toast.success("Welcome back! Your scheduled account deletion has been cancelled.");
      } else {
        toast.success(`Welcome back, ${res.data.user.name}!`);
      }
      navigate("/");
    } catch (error) {
      const data = error.response?.data;
      if (error.response?.status === 403 && data?.requiresVerification) {
        setVerificationPendingEmail(data.email || trimmedEmail);
      } else {
        setVerificationPendingEmail("");
      }
      const msg = data?.message || "Authentication failed. Please try again.";
      setErrorMessage(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    const targetEmail = (verificationPendingEmail || email).trim();
    if (!targetEmail) {
      setErrorMessage("Please enter your email address first.");
      return;
    }

    setResendingVerification(true);
    setErrorMessage("");
    try {
      const res = await api.post("/auth/resend-verification", { email: targetEmail });
      setVerificationNotice(
        res.data?.message ||
          "If an unverified account exists for that email, a new verification link has been sent."
      );
      toast.success("Verification email sent!");
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to resend verification email. Please try again."
      );
    } finally {
      setResendingVerification(false);
    }
  };

  const switchMode = (nextMode) => {
    setMode(nextMode);
    setErrorMessage("");
    setVerificationNotice("");
  };

  return (
    <div
      className={`min-h-[100dvh] w-full flex items-center justify-center p-3 sm:p-4 lg:p-6 transition-colors duration-200 ${
        isDark ? "bg-[#090d1a]" : "bg-[#eef1f8]"
      }`}
    >
      {/* Main Split Container */}
      <div
        className={`w-full max-w-[1380px] rounded-[28px] overflow-hidden border shadow-2xl grid grid-cols-1 lg:grid-cols-[1.48fr_1fr] mv-scale-in ${
          isDark
            ? "bg-[#0f172a] border-slate-800 shadow-black/50"
            : "bg-white border-slate-200/80 shadow-slate-300/60"
        }`}
      >
        {/* Left Hero Artwork Panel */}
        <div className="relative hidden p-3 lg:flex lg:items-center lg:justify-center">
          <div className="relative w-full h-full min-h-[580px] overflow-hidden rounded-2xl shadow-lg">
            <img
              src="/login_reference.png"
              alt="MindVault — Your Notes, Ideas & Knowledge All in One Place"
              width="837"
              height="645"
              className="object-cover object-center w-full h-full select-none"
              loading="eager"
            />
          </div>
        </div>

        {/* Right Authentication Panel */}
        <div className="relative flex flex-col justify-center px-6 py-10 sm:px-10 lg:px-12">
          {/* Top-right Theme Toggle */}
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
            title={isDark ? "Switch to light mode" : "Switch to dark mode"}
            className={`absolute top-5 right-5 flex items-center justify-center w-9 h-9 rounded-xl border mv-btn-press ${
              isDark
                ? "border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-amber-400"
                : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm"
            }`}
          >
            {isDark ? <SunIcon key="sun" className="w-4 h-4 mv-icon-pop" /> : <MoonIcon key="moon" className="w-4 h-4 mv-icon-pop" />}
          </button>

          <div className="w-full max-w-sm mx-auto space-y-5">
            {/* Mobile / Tablet hero banner */}
            <div className={`overflow-hidden border rounded-2xl shadow-md lg:hidden ${isDark ? "border-slate-700/60" : "border-slate-200/80"}`}>
              <img
                src="/mobile_login_image.webp"
                alt="MindVault — Your Notes, Ideas & Knowledge All in One Place"
                width="685"
                height="327"
                className="block w-full h-auto"
                loading="eager"
              />
            </div>

            {/* Brand Emblem + Headline */}
            <div className="flex flex-col items-center text-center">
              <div className="w-16 h-16 mb-4 overflow-hidden shadow-lg rounded-2xl shadow-indigo-900/25 bg-[#0e1026] ring-1 ring-indigo-500/30 mv-float">
                <img
                  src="/mindvault_logo.webp"
                  alt="MindVault logo"
                  width="64"
                  height="64"
                  className="object-cover w-full h-full scale-[1.45]"
                />
              </div>

              <h1
                className={`text-3xl font-extrabold tracking-tight ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                {mode === "login" ? (
                  <>
                    Welcome{" "}
                    <span className="text-transparent bg-gradient-to-r from-[#7c3aed] to-[#2563eb] bg-clip-text">
                      Back!
                    </span>
                  </>
                ) : (
                  <>
                    Create{" "}
                    <span className="text-transparent bg-gradient-to-r from-[#7c3aed] to-[#2563eb] bg-clip-text">
                      Account
                    </span>
                  </>
                )}
              </h1>

              <p
                className={`mt-1.5 text-sm ${
                  isDark ? "text-slate-400" : "text-slate-500"
                }`}
              >
                {mode === "login"
                  ? "Sign in to continue to your MindVault."
                  : "Start capturing and organizing your notes."}
              </p>
            </div>

            {/* Segmented Mode Tabs */}
            <div
              role="tablist"
              className={`grid grid-cols-2 p-1 rounded-xl ${
                isDark ? "bg-slate-800/90" : "bg-slate-100"
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === "login"}
                onClick={() => switchMode("login")}
                className={`py-2 text-sm font-semibold rounded-lg transition-all duration-200 ${
                  mode === "login"
                    ? "bg-gradient-to-r from-[#7c3aed] to-[#2563eb] text-white shadow-md shadow-indigo-500/25"
                    : isDark
                      ? "text-slate-400 hover:text-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === "signup"}
                onClick={() => switchMode("signup")}
                className={`py-2 text-sm font-semibold rounded-lg transition-all duration-200 ${
                  mode === "signup"
                    ? "bg-gradient-to-r from-[#7c3aed] to-[#2563eb] text-white shadow-md shadow-indigo-500/25"
                    : isDark
                      ? "text-slate-400 hover:text-slate-200"
                      : "text-slate-600 hover:text-slate-900"
                }`}
              >
                Create Account
              </button>
            </div>

            {/* 5-Day Scheduled Deletion Notice */}
            {deletionDateText && (
              <div
                role="status"
                className={`p-3 text-xs leading-relaxed border rounded-xl border-amber-500/30 bg-amber-500/10 mv-slide-down ${
                  isDark ? "text-amber-300" : "text-amber-800"
                }`}
              >
                Your account is scheduled for permanent deletion in <strong>5 days</strong> (
                {deletionDateText}). Sign back in before then to cancel.
              </div>
            )}

            {/* Email Verified / Password Reset Success Banner */}
            {(verifiedParam || resetParam) && !displayedError && !verificationNotice && (
              <div
                role="status"
                className={`flex items-start gap-2.5 p-3 text-xs leading-relaxed border rounded-xl border-emerald-500/30 bg-emerald-500/10 mv-slide-down ${
                  isDark ? "text-emerald-300" : "text-emerald-800"
                }`}
              >
                <CheckCircle2Icon className="flex-shrink-0 w-4 h-4 mt-0.5 text-emerald-500" />
                <span>
                  {resetParam
                    ? "Password reset successfully! Sign in with your new password."
                    : "Email verified successfully! You can now sign in to MindVault."}
                </span>
              </div>
            )}

            {/* Verification Pending Banner */}
            {verificationNotice && (
              <div
                role="status"
                className={`p-3.5 space-y-2.5 text-xs leading-relaxed border rounded-xl border-indigo-500/30 bg-indigo-500/10 mv-slide-down ${
                  isDark ? "text-indigo-200" : "text-indigo-900"
                }`}
              >
                <p>{verificationNotice}</p>
                {verificationPendingEmail && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={resendingVerification}
                    className="inline-flex items-center gap-1.5 font-semibold text-violet-500 hover:text-violet-400 hover:underline disabled:opacity-60"
                  >
                    {resendingVerification ? (
                      <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCwIcon className="w-3.5 h-3.5" />
                    )}
                    Resend verification email
                  </button>
                )}
              </div>
            )}

            {/* Error Alert */}
            {displayedError && (
              <div
                role="alert"
                className={`p-3 space-y-2 text-xs font-medium border rounded-xl border-rose-500/30 bg-rose-500/10 mv-slide-down ${
                  isDark ? "text-rose-300" : "text-rose-700"
                }`}
              >
                <p>{displayedError}</p>
                {verificationPendingEmail && !verificationNotice && (
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={resendingVerification}
                    className={`inline-flex items-center gap-1.5 font-semibold underline disabled:opacity-60 ${
                      isDark ? "text-rose-200 hover:text-white" : "text-rose-800 hover:text-rose-950"
                    }`}
                  >
                    {resendingVerification ? (
                      <LoaderIcon className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <RefreshCwIcon className="w-3.5 h-3.5" />
                    )}
                    Resend verification email
                  </button>
                )}
              </div>
            )}

            {/* Email + Password Form */}
            <form key={mode} onSubmit={handleSubmit} className="space-y-3.5 mv-fade-in">
              {mode === "signup" && (
                <label
                  className={`flex items-center gap-2.5 h-11 px-3.5 rounded-xl border transition-all focus-within:ring-2 focus-within:ring-violet-500/30 focus-within:border-violet-500 ${
                    isDark
                      ? "bg-slate-800/70 border-slate-700 text-white"
                      : "bg-white border-slate-200 text-slate-900"
                  }`}
                >
                  <UserIcon className="flex-shrink-0 w-4 h-4 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Full name"
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full text-sm bg-transparent outline-none placeholder:text-slate-400"
                    required
                  />
                </label>
              )}

              <label
                className={`flex items-center gap-2.5 h-11 px-3.5 rounded-xl border transition-all focus-within:ring-2 focus-within:ring-violet-500/30 focus-within:border-violet-500 ${
                  isDark
                    ? "bg-slate-800/70 border-slate-700 text-white"
                    : "bg-white border-slate-200 text-slate-900"
                }`}
              >
                <MailIcon className="flex-shrink-0 w-4 h-4 text-slate-400" />
                <input
                  type="email"
                  placeholder="Email address"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full text-sm bg-transparent outline-none placeholder:text-slate-400"
                  required
                />
              </label>

              <label
                className={`flex items-center gap-2.5 h-11 px-3.5 rounded-xl border transition-all focus-within:ring-2 focus-within:ring-violet-500/30 focus-within:border-violet-500 ${
                  isDark
                    ? "bg-slate-800/70 border-slate-700 text-white"
                    : "bg-white border-slate-200 text-slate-900"
                }`}
              >
                <LockIcon className="flex-shrink-0 w-4 h-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  placeholder={mode === "signup" ? "Password (min 8 characters)" : "Password"}
                  autoComplete={mode === "signup" ? "new-password" : "current-password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full text-sm bg-transparent outline-none placeholder:text-slate-400"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className={`transition-colors text-slate-400 ${
                    isDark ? "hover:text-slate-200" : "hover:text-slate-600"
                  }`}
                >
                  {showPassword ? (
                    <EyeOffIcon className="w-4 h-4" />
                  ) : (
                    <EyeIcon className="w-4 h-4" />
                  )}
                </button>
              </label>

              {mode === "login" && (
                <div className="flex justify-end -mt-1">
                  <Link
                    to="/forgot-password"
                    className={`text-xs font-medium transition-colors ${
                      isDark
                        ? "text-violet-400 hover:text-violet-300"
                        : "text-violet-600 hover:text-violet-700"
                    }`}
                  >
                    Forgot password?
                  </Link>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-white shadow-lg h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:opacity-95 shadow-indigo-500/25 disabled:opacity-60 mv-btn-press"
              >
                {submitting ? (
                  <>
                    <LoaderIcon className="w-4 h-4 animate-spin" />
                    {mode === "signup" ? "Creating account..." : "Signing in..."}
                  </>
                ) : mode === "signup" ? (
                  "Create Account"
                ) : (
                  "Sign In"
                )}
              </button>

              {mode === "signup" && (
                <p
                  className={`text-center text-xs leading-relaxed ${
                    isDark ? "text-slate-400" : "text-slate-500"
                  }`}
                >
                  MindVault is for users 18 and over. By creating an account, you acknowledge our{" "}
                  <Link
                    to="/privacy"
                    className={`font-medium underline underline-offset-2 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-violet-500 ${
                      isDark
                        ? "text-violet-400 hover:text-violet-300"
                        : "text-violet-600 hover:text-violet-700"
                    }`}
                  >
                    Privacy Policy
                  </Link>
                  .
                </p>
              )}
            </form>

            {/* Divider */}
            <div className="flex items-center gap-3 pt-1">
              <div
                className={`flex-1 h-px ${isDark ? "bg-slate-800" : "bg-slate-200"}`}
              />
              <span
                className={`text-[11px] font-medium tracking-wider uppercase ${
                  isDark ? "text-slate-500" : "text-slate-400"
                }`}
              >
                Or continue with
              </span>
              <div
                className={`flex-1 h-px ${isDark ? "bg-slate-800" : "bg-slate-200"}`}
              />
            </div>

            {/* Side-by-Side OAuth Buttons */}
            <div className="grid grid-cols-2 gap-3">
              {providers.google ? (
                <a
                  href={`${API_BASE}/auth/google`}
                  className={`flex items-center justify-center gap-2 h-11 rounded-xl border text-sm font-semibold transition-all ${
                    isDark
                      ? "bg-slate-800/70 border-slate-700 text-white hover:bg-slate-800"
                      : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50 shadow-sm"
                  }`}
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
                    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
                    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.53 12-4.53z" fill="#EA4335" />
                  </svg>
                  Google
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className={`flex items-center justify-center gap-2 text-sm font-semibold border opacity-50 cursor-not-allowed h-11 rounded-xl ${
                    isDark ? "border-slate-700 text-slate-400" : "border-slate-300 text-slate-500"
                  }`}
                  title="Google OAuth is not configured"
                >
                  Google
                </button>
              )}

              {providers.github ? (
                <a
                  href={`${API_BASE}/auth/github`}
                  className={`flex items-center justify-center gap-2 h-11 rounded-xl border text-sm font-semibold transition-all ${
                    isDark
                      ? "bg-slate-800/70 border-slate-700 text-white hover:bg-slate-800"
                      : "bg-white border-slate-200 text-slate-800 hover:bg-slate-50 shadow-sm"
                  }`}
                >
                  <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.11.78-.25.78-.55 0-.27-.01-1.17-.02-2.12-3.2.69-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.69-1.28-1.69-1.04-.71.08-.7.08-.7 1.15.08 1.76 1.19 1.76 1.19 1.02 1.75 2.68 1.24 3.34.95.1-.74.4-1.24.73-1.53-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.29 1.18-3.09-.12-.29-.51-1.46.11-3.04 0 0 .97-.31 3.16 1.18a10.9 10.9 0 0 1 5.76 0c2.2-1.49 3.16-1.18 3.16-1.18.62 1.58.23 2.75.11 3.04.74.8 1.18 1.83 1.18 3.09 0 4.41-2.69 5.39-5.26 5.67.41.36.78 1.06.78 2.13 0 1.54-.01 2.78-.01 3.16 0 .31.21.67.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z" />
                  </svg>
                  GitHub
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className={`flex items-center justify-center gap-2 text-sm font-semibold border opacity-50 cursor-not-allowed h-11 rounded-xl ${
                    isDark ? "border-slate-700 text-slate-400" : "border-slate-300 text-slate-500"
                  }`}
                  title="GitHub OAuth is not configured"
                >
                  GitHub
                </button>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

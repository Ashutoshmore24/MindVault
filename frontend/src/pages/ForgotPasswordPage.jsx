import { useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  LoaderIcon,
  MailIcon,
  MoonIcon,
  SendIcon,
  SunIcon,
} from "lucide-react";
import api from "../lib/axios";
import { useTheme } from "../lib/themeContext";
import { useDocumentSeo } from "../lib/seo";

export default function ForgotPasswordPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  useDocumentSeo({
    title: "Forgot Password — MindVault",
    description: "Request a secure password reset link for your MindVault account.",
    robots: "noindex, nofollow",
  });

  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedMessage, setSubmittedMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");
    setSubmittedMessage("");

    const trimmed = email.trim();
    if (!trimmed) {
      setErrorMessage("Please enter your email address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/auth/forgot-password", { email: trimmed });
      setSubmittedMessage(
        res.data?.message ||
          "If an account exists for that email, a password reset link has been sent."
      );
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message || "Failed to send password reset email. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className={`min-h-[100dvh] w-full flex items-center justify-center p-4 transition-colors duration-200 ${
        isDark ? "bg-[#090d1a]" : "bg-[#eef1f8]"
      }`}
    >
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={isDark ? "Switch to light mode" : "Switch to dark mode"}
        className={`fixed top-5 right-5 flex items-center justify-center w-9 h-9 rounded-xl border mv-btn-press ${
          isDark
            ? "border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-amber-400"
            : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700 shadow-sm"
        }`}
      >
        {isDark ? (
          <SunIcon key="sun" className="w-4 h-4 mv-icon-pop" />
        ) : (
          <MoonIcon key="moon" className="w-4 h-4 mv-icon-pop" />
        )}
      </button>

      <div
        className={`w-full max-w-md rounded-[28px] border shadow-2xl p-6 sm:p-8 mv-scale-in ${
          isDark
            ? "bg-[#0f172a] border-slate-800 shadow-black/50"
            : "bg-white border-slate-200/80 shadow-slate-300/60"
        }`}
      >
        <div className="space-y-5">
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

            <h1 className={`text-2xl font-extrabold tracking-tight ${isDark ? "text-white" : "text-slate-900"}`}>
              Forgot{" "}
              <span className="text-transparent bg-gradient-to-r from-[#7c3aed] to-[#2563eb] bg-clip-text">
                Password?
              </span>
            </h1>
            <p className={`mt-1.5 text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
              Enter your email address and we&apos;ll send you a secure reset link valid for 30 minutes.
            </p>
          </div>

          {submittedMessage && (
            <div
              role="status"
              className={`flex items-start gap-2.5 p-3.5 text-xs leading-relaxed border rounded-xl border-emerald-500/30 bg-emerald-500/10 mv-slide-down ${
                isDark ? "text-emerald-300" : "text-emerald-800"
              }`}
            >
              <CheckCircle2Icon className="flex-shrink-0 w-4 h-4 mt-0.5 text-emerald-500" />
              <span>{submittedMessage}</span>
            </div>
          )}

          {errorMessage && (
            <div
              role="alert"
              className={`p-3 text-xs font-medium border rounded-xl border-rose-500/30 bg-rose-500/10 mv-slide-down ${
                isDark ? "text-rose-300" : "text-rose-700"
              }`}
            >
              {errorMessage}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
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
                className="w-full text-base bg-transparent outline-none sm:text-sm placeholder:text-slate-400"
                required
              />
            </label>

            <button
              type="submit"
              disabled={submitting}
              className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-white shadow-lg h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:opacity-95 shadow-indigo-500/25 disabled:opacity-60 mv-btn-press"
            >
              {submitting ? (
                <>
                  <LoaderIcon className="w-4 h-4 animate-spin" />
                  Sending reset link...
                </>
              ) : (
                <>
                  <SendIcon className="w-4 h-4" />
                  Send Reset Link
                </>
              )}
            </button>
          </form>

          <div className="pt-1 text-center">
            <Link
              to="/login"
              className={`inline-flex items-center gap-1.5 text-sm font-medium transition-colors ${
                isDark
                  ? "text-slate-400 hover:text-white"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <ArrowLeftIcon className="w-4 h-4" />
              Back to Sign In
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

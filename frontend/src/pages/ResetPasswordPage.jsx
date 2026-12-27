import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeftIcon,
  EyeIcon,
  EyeOffIcon,
  KeyRoundIcon,
  LoaderIcon,
  LockIcon,
  MoonIcon,
  SunIcon,
  XCircleIcon,
} from "lucide-react";
import api from "../lib/axios";
import { useTheme } from "../lib/themeContext";
import { useDocumentSeo } from "../lib/seo";

export default function ResetPasswordPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  useDocumentSeo({
    title: "Reset Password — MindVault",
    description: "Set a new password for your MindVault account.",
    robots: "noindex, nofollow",
  });
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMessage("");

    if (newPassword.length < 8) {
      setErrorMessage("New password must be at least 8 characters long.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.post("/auth/reset-password", {
        token,
        newPassword,
        confirmPassword,
      });
      toast.success(
        res.data?.message || "Password reset successfully! Please sign in with your new password."
      );
      navigate("/login?reset=1");
    } catch (error) {
      setErrorMessage(
        error.response?.data?.message ||
          "This password reset link is invalid or has expired. Please request a new one."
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
        {!token ? (
          <div className="flex flex-col items-center space-y-5 text-center mv-fade-in">
            <div className="flex items-center justify-center w-14 h-14 rounded-full bg-rose-500/15 text-rose-500">
              <XCircleIcon className="w-8 h-8" />
            </div>
            <div className="space-y-1.5">
              <h1 className={`text-2xl font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}>
                Reset Link Missing
              </h1>
              <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                This password reset link is missing its token or is incomplete. Please request a new reset email.
              </p>
            </div>
            <Link
              to="/forgot-password"
              className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-white shadow-lg h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:opacity-95 shadow-indigo-500/25 mv-btn-press"
            >
              Request New Reset Link
            </Link>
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
        ) : (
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
                Reset{" "}
                <span className="text-transparent bg-gradient-to-r from-[#7c3aed] to-[#2563eb] bg-clip-text">
                  Password
                </span>
              </h1>
              <p className={`mt-1.5 text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                Choose a strong new password. All existing sessions will be signed out.
              </p>
            </div>

            {errorMessage && (
              <div
                role="alert"
                className={`p-3 text-xs font-medium border rounded-xl border-rose-500/30 bg-rose-500/10 mv-slide-down ${
                  isDark ? "text-rose-300" : "text-rose-700"
                }`}
              >
                <p>{errorMessage}</p>
                {(errorMessage.toLowerCase().includes("expired") ||
                  errorMessage.toLowerCase().includes("invalidated") ||
                  errorMessage.toLowerCase().includes("failed attempts")) && (
                  <Link
                    to="/forgot-password"
                    className="inline-block mt-1.5 font-semibold underline"
                  >
                    Request a new reset link
                  </Link>
                )}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-3.5">
              <label
                className={`flex items-center gap-2.5 h-11 px-3.5 rounded-xl border transition-all focus-within:ring-2 focus-within:ring-violet-500/30 focus-within:border-violet-500 ${
                  isDark
                    ? "bg-slate-800/70 border-slate-700 text-white"
                    : "bg-white border-slate-200 text-slate-900"
                }`}
              >
                <LockIcon className="flex-shrink-0 w-4 h-4 text-slate-400" />
                <input
                  type={showNew ? "text" : "password"}
                  placeholder="New password (min 8 characters)"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full text-base bg-transparent outline-none sm:text-sm placeholder:text-slate-400"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowNew((prev) => !prev)}
                  aria-label={showNew ? "Hide password" : "Show password"}
                  className={`transition-colors text-slate-400 ${
                    isDark ? "hover:text-slate-200" : "hover:text-slate-600"
                  }`}
                >
                  {showNew ? <EyeOffIcon className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                </button>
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
                  type={showConfirm ? "text" : "password"}
                  placeholder="Confirm new password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full text-base bg-transparent outline-none sm:text-sm placeholder:text-slate-400"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowConfirm((prev) => !prev)}
                  aria-label={showConfirm ? "Hide password" : "Show password"}
                  className={`transition-colors text-slate-400 ${
                    isDark ? "hover:text-slate-200" : "hover:text-slate-600"
                  }`}
                >
                  {showConfirm ? (
                    <EyeOffIcon className="w-4 h-4" />
                  ) : (
                    <EyeIcon className="w-4 h-4" />
                  )}
                </button>
              </label>

              <button
                type="submit"
                disabled={submitting}
                className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-white shadow-lg h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:opacity-95 shadow-indigo-500/25 disabled:opacity-60 mv-btn-press"
              >
                {submitting ? (
                  <>
                    <LoaderIcon className="w-4 h-4 animate-spin" />
                    Resetting password...
                  </>
                ) : (
                  <>
                    <KeyRoundIcon className="w-4 h-4" />
                    Reset Password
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
        )}
      </div>
    </div>
  );
}

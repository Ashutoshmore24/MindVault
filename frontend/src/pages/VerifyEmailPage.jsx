import { useEffect, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  ArrowLeftIcon,
  CheckCircle2Icon,
  LoaderIcon,
  MailIcon,
  MoonIcon,
  RefreshCwIcon,
  SunIcon,
  XCircleIcon,
} from "lucide-react";
import api from "../lib/axios";
import { useTheme } from "../lib/themeContext";
import { useDocumentSeo } from "../lib/seo";

export default function VerifyEmailPage() {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";
  useDocumentSeo({
    title: "Verify Email — MindVault",
    description: "Verify your email address to activate your MindVault account.",
    robots: "noindex, nofollow",
  });
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";

  // "verifying" | "success" | "error"
  const [status, setStatus] = useState(token ? "verifying" : "error");
  const [message, setMessage] = useState(
    token
      ? "Verifying your email address..."
      : "No verification token was found in this link. Enter your email below to request a new one."
  );
  const [email, setEmail] = useState("");
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState("");
  const [resendError, setResendError] = useState("");
  const verifiedOnceRef = useRef(false);

  useEffect(() => {
    if (!token || verifiedOnceRef.current) return;
    verifiedOnceRef.current = true;

    api
      .post("/auth/verify-email", { token })
      .then((res) => {
        setStatus("success");
        setMessage(
          res.data?.message || "Email verified successfully! You can now sign in to MindVault."
        );
      })
      .catch((error) => {
        setStatus("error");
        setMessage(
          error.response?.data?.message ||
            "This verification link is invalid or has expired. Please request a new one."
        );
      });
  }, [token]);

  const handleResend = async (e) => {
    e.preventDefault();
    setResendFeedback("");
    setResendError("");

    const trimmed = email.trim();
    if (!trimmed) {
      setResendError("Please enter your email address.");
      return;
    }

    setResending(true);
    try {
      const res = await api.post("/auth/resend-verification", { email: trimmed });
      const msg =
        res.data?.message ||
        "If an unverified account exists for that email, a new verification link has been sent.";
      setResendFeedback(msg);
      toast.success("Verification email requested!");
    } catch (error) {
      setResendError(
        error.response?.data?.message || "Could not send verification email right now."
      );
    } finally {
      setResending(false);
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
        <div className="flex flex-col items-center text-center">
          <div className="w-16 h-16 mb-5 overflow-hidden shadow-lg rounded-2xl shadow-indigo-900/25 bg-[#0e1026] ring-1 ring-indigo-500/30 mv-float">
            <img
              src="/mindvault_logo.webp"
              alt="MindVault logo"
              width="64"
              height="64"
              className="object-cover w-full h-full scale-[1.45]"
            />
          </div>

          {status === "verifying" && (
            <div className="space-y-3 mv-fade-in">
              <LoaderIcon className="w-10 h-10 mx-auto text-violet-500 animate-spin" />
              <h1 className={`text-2xl font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}>
                Verifying Email
              </h1>
              <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                {message}
              </p>
            </div>
          )}

          {status === "success" && (
            <div className="w-full space-y-5 mv-fade-in">
              <div className="flex items-center justify-center w-14 h-14 mx-auto rounded-full bg-emerald-500/15 text-emerald-500">
                <CheckCircle2Icon className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className={`text-2xl font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}>
                  Email{" "}
                  <span className="text-transparent bg-gradient-to-r from-[#7c3aed] to-[#2563eb] bg-clip-text">
                    Verified!
                  </span>
                </h1>
                <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {message}
                </p>
              </div>
              <Link
                to="/login?verified=1"
                className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-white shadow-lg h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:opacity-95 shadow-indigo-500/25 mv-btn-press"
              >
                Go to Sign In
              </Link>
            </div>
          )}

          {status === "error" && (
            <div className="w-full space-y-5 mv-fade-in">
              <div className="flex items-center justify-center w-14 h-14 mx-auto rounded-full bg-rose-500/15 text-rose-500">
                <XCircleIcon className="w-8 h-8" />
              </div>
              <div className="space-y-1.5">
                <h1 className={`text-2xl font-extrabold ${isDark ? "text-white" : "text-slate-900"}`}>
                  Link Invalid or Expired
                </h1>
                <p className={`text-sm ${isDark ? "text-slate-400" : "text-slate-500"}`}>
                  {message}
                </p>
              </div>

              {resendFeedback && (
                <div
                  role="status"
                  className={`p-3 text-xs font-medium text-left border rounded-xl border-emerald-500/30 bg-emerald-500/10 mv-slide-down ${
                    isDark ? "text-emerald-300" : "text-emerald-700"
                  }`}
                >
                  {resendFeedback}
                </div>
              )}

              {resendError && (
                <div
                  role="alert"
                  className={`p-3 text-xs font-medium text-left border rounded-xl border-rose-500/30 bg-rose-500/10 mv-slide-down ${
                    isDark ? "text-rose-300" : "text-rose-700"
                  }`}
                >
                  {resendError}
                </div>
              )}

              <form onSubmit={handleResend} className="space-y-3 text-left">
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
                    placeholder="Enter your email address"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full text-base bg-transparent outline-none sm:text-sm placeholder:text-slate-400"
                    required
                  />
                </label>

                <button
                  type="submit"
                  disabled={resending}
                  className="flex items-center justify-center w-full gap-2 text-sm font-semibold text-white shadow-lg h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:opacity-95 shadow-indigo-500/25 disabled:opacity-60 mv-btn-press"
                >
                  {resending ? (
                    <>
                      <LoaderIcon className="w-4 h-4 animate-spin" />
                      Sending link...
                    </>
                  ) : (
                    <>
                      <RefreshCwIcon className="w-4 h-4" />
                      Resend Verification Email
                    </>
                  )}
                </button>
              </form>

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
          )}
        </div>
      </div>
    </div>
  );
}

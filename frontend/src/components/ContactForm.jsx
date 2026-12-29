import { useState } from "react";
import {
  AlertCircleIcon,
  CheckCircle2Icon,
  Loader2Icon,
  SendIcon,
} from "lucide-react";
import { useTheme } from "../lib/themeContext";

const WEB3FORMS_ENDPOINT = "https://api.web3forms.com/submit";
const WEB3FORMS_ACCESS_KEY = "f58d48b7-73b2-48ad-aa37-4e6e14af7f61";

export default function ContactForm() {
  const { theme } = useTheme();
  const isDark = theme === "dark";

  const [status, setStatus] = useState("idle"); // "idle" | "sending" | "success" | "error"
  const [message, setMessage] = useState("");

  const inputClass = `w-full px-3.5 py-2.5 text-sm rounded-xl border transition-all outline-none focus:ring-2 focus:ring-violet-500/40 focus:border-violet-500 ${
    isDark
      ? "bg-[#060913]/75 border-white/10 text-slate-100 placeholder:text-slate-500"
      : "bg-white border-slate-300/90 text-slate-900 placeholder:text-slate-400"
  }`;

  const labelClass = `block mb-1.5 text-xs font-semibold ${
    isDark ? "text-slate-300" : "text-slate-700"
  }`;

  const onSubmit = async (event) => {
    event.preventDefault();
    setStatus("sending");
    setMessage("");

    const form = event.currentTarget;
    const formData = new FormData(form);
    formData.append("access_key", WEB3FORMS_ACCESS_KEY);

    try {
      const response = await fetch(WEB3FORMS_ENDPOINT, {
        method: "POST",
        body: formData,
      });

      const data = await response.json();
      if (data.success) {
        setStatus("success");
        setMessage("Message sent! Thanks for reaching out—we'll get back to you soon.");
        form.reset();
      } else {
        setStatus("error");
        setMessage(
          data.message || "Something went wrong while sending your message. Please try again."
        );
      }
    } catch {
      setStatus("error");
      setMessage("Network error. Please check your connection and try again.");
    }
  };

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <input type="hidden" name="subject" value="New MindVault Contact Query" />
      <input type="hidden" name="from_name" value="MindVault Landing Page" />
      <input
        type="checkbox"
        name="botcheck"
        tabIndex={-1}
        autoComplete="off"
        className="hidden"
        aria-hidden="true"
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="contact-name" className={labelClass}>
            Name
          </label>
          <input
            id="contact-name"
            type="text"
            name="name"
            required
            autoComplete="name"
            placeholder="Your name"
            className={inputClass}
          />
        </div>

        <div>
          <label htmlFor="contact-email" className={labelClass}>
            Email
          </label>
          <input
            id="contact-email"
            type="email"
            name="email"
            required
            autoComplete="email"
            placeholder="you@example.com"
            className={inputClass}
          />
        </div>
      </div>

      <div>
        <label htmlFor="contact-message" className={labelClass}>
          Message
        </label>
        <textarea
          id="contact-message"
          name="message"
          required
          rows={4}
          placeholder="Ask a question, report a bug, or share an idea..."
          className={`${inputClass} resize-y min-h-[112px]`}
        />
      </div>

      {status === "success" && (
        <div
          role="status"
          className={`flex items-start gap-2.5 p-3 text-xs leading-relaxed border rounded-xl border-emerald-500/30 bg-emerald-500/10 mv-slide-down ${
            isDark ? "text-emerald-300" : "text-emerald-800"
          }`}
        >
          <CheckCircle2Icon className="flex-shrink-0 w-4 h-4 mt-0.5 text-emerald-500" />
          <span>{message}</span>
        </div>
      )}

      {status === "error" && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 p-3 text-xs leading-relaxed border rounded-xl border-rose-500/30 bg-rose-500/10 mv-slide-down ${
            isDark ? "text-rose-300" : "text-rose-700"
          }`}
        >
          <AlertCircleIcon className="flex-shrink-0 w-4 h-4 mt-0.5 text-rose-500" />
          <span>{message}</span>
        </div>
      )}

      <div className="flex flex-col gap-3 pt-1 sm:flex-row sm:items-center sm:justify-between">
        <p className={`text-[11px] leading-snug ${isDark ? "text-slate-500" : "text-slate-500"}`}>
          Don&apos;t include passwords or sensitive info. Delivered via Web3Forms.
        </p>
        <button
          type="submit"
          disabled={status === "sending"}
          className="inline-flex items-center justify-center flex-shrink-0 gap-2 px-6 text-sm font-semibold text-white shadow-md h-11 rounded-xl bg-gradient-to-r from-[#7c3aed] to-[#2563eb] hover:brightness-110 shadow-violet-600/25 disabled:opacity-60 disabled:cursor-not-allowed mv-btn-press"
        >
          {status === "sending" ? (
            <>
              <Loader2Icon className="w-4 h-4 animate-spin" />
              <span>Sending...</span>
            </>
          ) : (
            <>
              <SendIcon className="w-4 h-4" />
              <span>Send Message</span>
            </>
          )}
        </button>
      </div>
    </form>
  );
}

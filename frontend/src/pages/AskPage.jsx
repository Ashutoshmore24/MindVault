import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircleIcon,
  ArrowLeftIcon,
  FileTextIcon,
  Loader2Icon,
  MessageSquareIcon,
  RotateCcwIcon,
  SendIcon,
  ShieldCheckIcon,
  SparklesIcon,
} from "lucide-react";
import toast from "react-hot-toast";
import Navbar from "../components/Navbar";
import api from "../lib/axios";
import { useDocumentSeo } from "../lib/seo";

const STARTER_QUESTIONS = [
  "Summarize my study plan or recent priorities",
  "What action items are open across my notes?",
  "How many days do I have to cancel account deletion?",
];

export default function AskPage({ user, setUser }) {
  useDocumentSeo({
    title: "Ask Your Notes — MindVault",
    description: "Ask questions answered strictly from your private MindVault notes.",
    robots: "noindex, nofollow",
  });

  const [messages, setMessages] = useState([]);
  const [question, setQuestion] = useState("");
  const [asking, setAsking] = useState(false);
  const [remaining, setRemaining] = useState(null);
  const bottomRef = useRef(null);
  const msgCounterRef = useRef(0);

  const nextId = (prefix) => {
    msgCounterRef.current += 1;
    return `${prefix}-${msgCounterRef.current}`;
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, asking]);

  const handleNewChat = () => {
    if (asking) return;
    setMessages([]);
    setQuestion("");
  };

  const submitQuestion = async (rawText) => {
    const trimmed = String(rawText ?? question).trim();
    if (!trimmed || asking) return;
    if (trimmed.length > 500) {
      toast.error("Question must be 500 characters or fewer.");
      return;
    }

    // Send prior in-memory exchanges only (never stored in localStorage or server DB)
    const historyPayload = messages
      .filter(
        (m) =>
          (m.role === "user" || m.role === "assistant") &&
          m.reason !== "notes_not_indexed" &&
          m.reason !== "notes_partially_indexed" &&
          typeof m.text === "string" &&
          m.text.trim()
      )
      .map((m) => ({ role: m.role, text: m.text.trim() }));

    const userMsg = {
      id: nextId("u"),
      role: "user",
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setQuestion("");
    setAsking(true);

    try {
      const res = await api.post("/api/notes/ask", {
        question: trimmed,
        history: historyPayload,
      });
      const data = res.data || {};
      if (typeof data.remaining === "number") {
        setRemaining(data.remaining);
      }

      setMessages((prev) => [
        ...prev,
        {
          id: nextId("a"),
          role: "assistant",
          found: Boolean(data.found),
          reason: data.reason || null,
          rewrittenQuestion: data.rewrittenQuestion || null,
          text: data.answer || "I couldn't find that in your notes or MindVault's policy.",
          sources: data.found && Array.isArray(data.sources) ? data.sources : [],
          chunksConsidered: data.chunksConsidered || 0,
        },
      ]);
    } catch (error) {
      const status = error.response?.status;
      const errMsg =
        error.response?.data?.message ||
        "Failed to answer your question. Please try again.";
      if (status === 429) {
        toast.error(errMsg, { duration: 5000 });
      }
      setMessages((prev) => [
        ...prev,
        {
          id: nextId("e"),
          role: "error",
          text: errMsg,
        },
      ]);
    } finally {
      setAsking(false);
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    submitQuestion(question);
  };

  return (
    <div className="flex flex-col h-[100dvh] overflow-hidden">
      <Navbar user={user} setUser={setUser} />

      <main className="flex flex-col flex-1 w-full max-w-4xl min-h-0 px-3 pt-4 pb-4 mx-auto sm:px-6 sm:pt-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-base-content/10">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <Link
                to="/"
                className="btn btn-ghost btn-xs sm:btn-sm -ml-2 gap-1 text-base-content/70"
              >
                <ArrowLeftIcon className="w-4 h-4" />
                <span className="hidden sm:inline">Notes</span>
              </Link>
              <h1 className="flex items-center gap-2 text-lg font-extrabold tracking-tight sm:text-2xl text-base-content">
                <SparklesIcon className="w-5 h-5 text-emerald-500" />
                Ask Your Notes
              </h1>
            </div>
            <p className="text-xs text-base-content/60">
              Answers use only your top 5 matching note sections. Don&apos;t use AI tools on sensitive or personal information.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {messages.length > 0 && (
              <button
                type="button"
                onClick={handleNewChat}
                disabled={asking}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium transition-colors border rounded-full border-base-content/15 bg-base-100/75 text-base-content/80 hover:border-emerald-500/40 hover:text-emerald-500 disabled:opacity-45 mv-btn-press"
              >
                <RotateCcwIcon className="w-3.5 h-3.5" />
                New chat
              </button>
            )}
            {typeof remaining === "number" && (
              <span className="px-2.5 py-1 text-xs font-medium border rounded-full border-emerald-500/25 bg-emerald-500/10 text-emerald-500">
                {remaining} left today
              </span>
            )}
          </div>
        </div>

        {/* Chat History */}
        <div className="flex-1 py-5 space-y-4 overflow-y-auto no-scrollbar">
          {messages.length === 0 && (
            <div className="flex flex-col items-center justify-center py-10 text-center space-y-5 mv-fade-up">
              <div className="flex items-center justify-center w-12 h-12 border rounded-2xl bg-emerald-500/10 border-emerald-500/25">
                <MessageSquareIcon className="w-5 h-5 text-emerald-500" />
              </div>
              <div className="max-w-md space-y-1.5">
                <h2 className="text-base font-bold sm:text-lg text-base-content">
                  Ask anything inside your vault
                </h2>
                <p className="text-xs leading-relaxed sm:text-sm text-base-content/60">
                  MindVault searches your indexed notes and MindVault&apos;s Privacy Policy semantically with Gemini Embedding 2 and generates grounded answers with Gemini (both unpaid tier). If neither has the answer, it will say so with no source links.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2">
                {STARTER_QUESTIONS.map((sample) => (
                  <button
                    key={sample}
                    type="button"
                    onClick={() => submitQuestion(sample)}
                    className="px-3 py-1.5 text-xs font-medium transition-colors border rounded-full border-base-content/15 bg-base-100/75 hover:border-emerald-500/45 hover:text-emerald-500 mv-btn-press"
                  >
                    {sample}
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((msg) => {
            if (msg.role === "user") {
              return (
                <div key={msg.id} className="flex justify-end mv-fade-up">
                  <div className="max-w-[85%] sm:max-w-[75%] px-4 py-2.5 text-sm leading-relaxed text-slate-950 font-medium rounded-2xl rounded-br-sm bg-emerald-500 shadow-sm">
                    {msg.text}
                  </div>
                </div>
              );
            }

            if (msg.role === "error") {
              return (
                <div key={msg.id} className="flex justify-start mv-fade-up">
                  <div
                    role="alert"
                    className="flex items-start gap-2 max-w-[90%] sm:max-w-[80%] px-4 py-3 text-xs sm:text-sm leading-relaxed border rounded-2xl rounded-bl-sm border-error/30 bg-error/10 text-error"
                  >
                    <AlertCircleIcon className="flex-shrink-0 w-4 h-4 mt-0.5" />
                    <span>{msg.text}</span>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className="flex justify-start mv-fade-up">
                <div className="max-w-[92%] sm:max-w-[82%] p-4 space-y-3 border shadow-sm rounded-2xl rounded-bl-sm bg-base-100/85 backdrop-blur-md border-base-content/10">
                  <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider uppercase text-emerald-500">
                    <SparklesIcon className="w-3.5 h-3.5" />
                    <span>
                      {msg.found
                        ? msg.sources.every((s) => s.sourceType === "policy")
                          ? "Answered from Privacy Policy"
                          : msg.sources.some((s) => s.sourceType === "policy")
                            ? `Answered from ${msg.sources.length} ${msg.sources.length === 1 ? "source" : "sources"}`
                            : `Answered from ${msg.sources.length} ${msg.sources.length === 1 ? "note" : "notes"}`
                        : msg.reason === "notes_not_indexed"
                          ? "Notes not indexed yet"
                          : msg.reason === "notes_partially_indexed"
                            ? "Notes still indexing"
                            : "Not found in your notes or policy"}
                    </span>
                  </div>

                  {msg.rewrittenQuestion && (
                    <p className="text-[11px] italic text-base-content/50">
                      Searched as: &ldquo;{msg.rewrittenQuestion}&rdquo;
                    </p>
                  )}

                  <p className="text-sm leading-relaxed whitespace-pre-line text-base-content/90">
                    {msg.text}
                  </p>

                  {msg.found && msg.sources.length > 0 && (
                    <div className="pt-2.5 space-y-2 border-t border-base-content/10">
                      <p className="text-[11px] font-semibold tracking-wider uppercase text-base-content/50">
                        Sources
                      </p>
                      <div className="space-y-1.5">
                        {msg.sources.map((src) => {
                          const isPolicy = src.sourceType === "policy";
                          const linkTo = isPolicy
                            ? src.url || `/privacy#${src.sectionId}`
                            : `/notes/${src.noteId}`;
                          const key = isPolicy ? `policy:${src.sectionId}` : src.noteId;
                          return (
                            <Link
                              key={key}
                              to={linkTo}
                              className="flex items-start gap-2.5 p-2.5 transition-colors border rounded-xl border-base-content/10 bg-base-200/40 hover:border-emerald-500/40 hover:bg-emerald-500/5"
                            >
                              {isPolicy ? (
                                <ShieldCheckIcon className="flex-shrink-0 w-4 h-4 mt-0.5 text-violet-400" />
                              ) : (
                                <FileTextIcon className="flex-shrink-0 w-4 h-4 mt-0.5 text-emerald-500" />
                              )}
                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="text-xs font-semibold truncate text-base-content">
                                    {isPolicy ? "Privacy Policy" : src.title}
                                  </span>
                                  {isPolicy && src.sectionTitle ? (
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-violet-500/10 text-violet-400">
                                      {src.sectionTitle}
                                    </span>
                                  ) : src.matchedChunks > 1 ? (
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500">
                                      {src.matchedChunks} matching sections
                                    </span>
                                  ) : null}
                                </div>
                                {src.snippet && (
                                  <p className="mt-0.5 text-[11px] leading-snug text-base-content/60 line-clamp-2">
                                    {src.snippet}
                                  </p>
                                )}
                              </div>
                            </Link>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {asking && (
            <div className="flex justify-start mv-fade-in" role="status" aria-live="polite">
              <div className="flex items-center gap-2 px-4 py-3 text-xs border rounded-2xl rounded-bl-sm bg-base-100/80 border-base-content/10 text-base-content/70">
                <Loader2Icon className="w-4 h-4 text-emerald-500 animate-spin" />
                <span>Searching your notes and composing a grounded answer...</span>
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input Form */}
        <form
          onSubmit={handleSubmit}
          className="pt-3 border-t border-base-content/10"
        >
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={question}
              onChange={(e) => setQuestion(e.target.value)}
              maxLength={500}
              disabled={asking}
              aria-label="Ask a question about your notes"
              placeholder="Ask a question about your notes..."
              className="flex-1 h-11 px-4 text-base transition-all border shadow-sm sm:text-sm rounded-2xl bg-base-100/85 border-base-content/15 text-base-content placeholder:text-base-content/45 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 focus:border-emerald-500/50"
            />
            <button
              type="submit"
              disabled={asking || !question.trim()}
              aria-label="Send question"
              className="inline-flex items-center justify-center flex-shrink-0 gap-1.5 h-11 px-4 text-sm font-semibold rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 disabled:opacity-45 mv-btn-press"
            >
              {asking ? (
                <Loader2Icon className="w-4 h-4 animate-spin" />
              ) : (
                <SendIcon className="w-4 h-4" />
              )}
              <span className="hidden sm:inline">Ask</span>
            </button>
          </div>
          <p className="mt-1.5 text-[11px] text-base-content/45">
            Queries are embedded and answered via Gemini unpaid tier (25 asks / 24h). Recent in-memory exchanges help rewrite follow-ups and are never saved.
          </p>
        </form>
      </main>
    </div>
  );
}

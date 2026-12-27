import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import toast from "react-hot-toast";
import {
  BoldIcon,
  CheckSquareIcon,
  Code2Icon,
  CodeIcon,
  Columns2Icon,
  EyeIcon,
  Heading2Icon,
  ItalicIcon,
  LinkIcon,
  ListIcon,
  ListOrderedIcon,
  Loader2Icon,
  MicIcon,
  MinusIcon,
  PenLineIcon,
  QuoteIcon,
  SquareIcon,
  StrikethroughIcon,
} from "lucide-react";
import api from "../lib/axios";

const RECORDING_MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/ogg;codecs=opus",
  "audio/ogg",
];

const pickSupportedAudioMimeType = () => {
  if (typeof window === "undefined" || typeof MediaRecorder === "undefined") {
    return "";
  }
  return (
    RECORDING_MIME_CANDIDATES.find((mime) => MediaRecorder.isTypeSupported?.(mime)) || ""
  );
};

const mimeToExtension = (mimeType = "") => {
  const base = mimeType.split(";")[0].toLowerCase();
  if (base.includes("mp4")) return "m4a";
  if (base.includes("ogg")) return "ogg";
  if (base.includes("wav")) return "wav";
  if (base.includes("mp3") || base.includes("mpeg")) return "mp3";
  return "webm";
};

const formatDuration = (seconds) => {
  const mins = Math.floor(seconds / 60);
  const secs = seconds % 60;
  return `${mins}:${String(secs).padStart(2, "0")}`;
};

const FORMAT_BUTTONS = [
  { id: "heading", label: "Heading", icon: Heading2Icon },
  { id: "bold", label: "Bold (Ctrl+B)", icon: BoldIcon },
  { id: "italic", label: "Italic (Ctrl+I)", icon: ItalicIcon },
  { id: "strike", label: "Strikethrough", icon: StrikethroughIcon },
  { id: "inlineCode", label: "Inline code", icon: CodeIcon },
  { id: "codeBlock", label: "Code block", icon: Code2Icon },
  { id: "quote", label: "Quote", icon: QuoteIcon },
  { id: "ul", label: "Bullet list", icon: ListIcon },
  { id: "ol", label: "Numbered list", icon: ListOrderedIcon },
  { id: "task", label: "Checklist", icon: CheckSquareIcon },
  { id: "link", label: "Link (Ctrl+K)", icon: LinkIcon },
  { id: "hr", label: "Divider", icon: MinusIcon },
];

const toggleTaskCheckboxAtIndex = (markdown, targetIndex) => {
  let current = 0;
  const lines = markdown.split("\n");
  let insideFence = false;

  const updated = lines.map((line) => {
    if (/^\s*```/.test(line)) {
      insideFence = !insideFence;
      return line;
    }
    if (insideFence) return line;

    const match = line.match(/^(\s*[-*+]\s+\[)([ xX])(\]\s+.*)$/);
    if (!match) return line;

    if (current === targetIndex) {
      current += 1;
      const nextMark = match[2].toLowerCase() === "x" ? " " : "x";
      return `${match[1]}${nextMark}${match[3]}`;
    }
    current += 1;
    return line;
  });

  return updated.join("\n");
};

function MarkdownView({ value, onToggleCheckbox, readOnly }) {
  if (!value?.trim()) {
    return (
      <p className="text-sm italic text-base-content/45">
        Nothing to preview yet. Switch to Write to start drafting with Markdown.
      </p>
    );
  }

  let checkboxIndex = 0;

  return (
    <div className="markdown-preview text-sm sm:text-base text-base-content/90">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          a: ({ ...props }) => (
            <a {...props} target="_blank" rel="noopener noreferrer" />
          ),
          input: (props) => {
            if (props.type === "checkbox") {
              const idx = checkboxIndex++;
              return (
                <input
                  type="checkbox"
                  checked={Boolean(props.checked)}
                  disabled={readOnly}
                  onChange={() => {
                    if (!readOnly && onToggleCheckbox) {
                      onToggleCheckbox(idx);
                    }
                  }}
                />
              );
            }
            return <input {...props} />;
          },
        }}
      >
        {value}
      </ReactMarkdown>
    </div>
  );
}

export default function RichMarkdownEditor({
  value,
  onChange,
  placeholder = "Write in Markdown, record a voice note, or click Fix Grammar...",
  readOnly = false,
  minHeightClass = "min-h-[260px] sm:min-h-[340px]",
}) {
  const [viewMode, setViewMode] = useState(readOnly ? "preview" : "write"); // write | split | preview
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [transcribing, setTranscribing] = useState(false);

  const textareaRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioChunksRef = useRef([]);
  const timerRef = useRef(null);
  const valueRef = useRef(value);

  useEffect(() => {
    valueRef.current = value;
  }, [value]);

  const stopMediaStream = () => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
      stopMediaStream();
    };
  }, []);

  const focusAndSelect = (start, end) => {
    requestAnimationFrame(() => {
      const el = textareaRef.current;
      if (!el) return;
      el.focus();
      el.setSelectionRange(start, end);
    });
  };

  const applyWrap = (prefix, suffix = prefix, fallbackText = "text") => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = value.slice(start, end) || fallbackText;
    const next = value.slice(0, start) + prefix + selected + suffix + value.slice(end);
    onChange(next);
    focusAndSelect(start + prefix.length, start + prefix.length + selected.length);
  };

  const applyLinePrefix = (prefix) => {
    const el = textareaRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const lineStart = value.lastIndexOf("\n", start - 1) + 1;
    const nextNewline = value.indexOf("\n", end);
    const lineEnd = nextNewline === -1 ? value.length : nextNewline;
    const block = value.slice(lineStart, lineEnd);
    const lines = block.split("\n");
    const transformed = lines
      .map((line, idx) => {
        if (prefix === "1. ") return `${idx + 1}. ${line}`;
        return `${prefix}${line}`;
      })
      .join("\n");
    const next = value.slice(0, lineStart) + transformed + value.slice(lineEnd);
    onChange(next);
    focusAndSelect(lineStart, lineStart + transformed.length);
  };

  const insertSnippet = (snippet) => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    const next = value.slice(0, start) + snippet + value.slice(end);
    onChange(next);
    focusAndSelect(start + snippet.length, start + snippet.length);
  };

  const handleKeyDown = (e) => {
    if (e.key === "Tab") {
      e.preventDefault();
      insertSnippet("  ");
      return;
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey) {
      if (e.key.toLowerCase() === "b") {
        e.preventDefault();
        applyWrap("**", "**", "bold text");
      } else if (e.key.toLowerCase() === "i") {
        e.preventDefault();
        applyWrap("*", "*", "italic text");
      } else if (e.key.toLowerCase() === "k") {
        e.preventDefault();
        applyWrap("[", "](https://)", "link text");
      }
    }
  };

  const insertTranscript = (transcript) => {
    const current = valueRef.current || "";
    const el = textareaRef.current;

    if (el && viewMode !== "preview") {
      const start = el.selectionStart;
      const end = el.selectionEnd;
      const before = current.slice(0, start);
      const after = current.slice(end);
      const leadSpace = before && !/[\s\n]$/.test(before) ? " " : "";
      const trailSpace = after && !/^[\s\n]/.test(after) ? " " : "";
      const next = `${before}${leadSpace}${transcript}${trailSpace}${after}`;
      onChange(next);
      const cursor = before.length + leadSpace.length + transcript.length;
      focusAndSelect(cursor, cursor);
    } else {
      const separator = current.trim() ? "\n\n" : "";
      onChange(`${current}${separator}${transcript}`);
    }
  };

  const uploadRecording = async (chunks, mimeType) => {
    const effectiveMime = mimeType || "audio/webm";
    const blob = new Blob(chunks, { type: effectiveMime });
    if (blob.size < 500) {
      toast.error("Recording was too short. Please try again.");
      return;
    }

    const ext = mimeToExtension(effectiveMime);
    const formData = new FormData();
    formData.append("audio", blob, `voice-note.${ext}`);

    setTranscribing(true);
    try {
      const res = await api.post("/api/notes/transcribe", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });
      const text = res.data?.text?.trim();
      if (text) {
        insertTranscript(text);
        toast.success("Voice note transcribed!");
      } else {
        toast.error("No speech detected in the recording.");
      }
    } catch (error) {
      toast.error(error.response?.data?.message || "Failed to transcribe audio.");
    } finally {
      setTranscribing(false);
    }
  };

  const startRecording = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error("Voice recording is not supported in this browser.");
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const preferredMime = pickSupportedAudioMimeType();
      const recorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);

      mediaStreamRef.current = stream;
      mediaRecorderRef.current = recorder;
      audioChunksRef.current = [];

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const chunks = audioChunksRef.current;
        const mimeType = recorder.mimeType || preferredMime || "audio/webm";
        stopMediaStream();
        setRecording(false);
        setRecordingSeconds(0);
        uploadRecording(chunks, mimeType);
      };

      recorder.start();
      setRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => prev + 1);
      }, 1000);
    } catch (error) {
      stopMediaStream();
      if (error.name === "NotAllowedError" || error.name === "PermissionDeniedError") {
        toast.error("Microphone permission denied. Please allow mic access.");
      } else {
        toast.error("Could not start microphone recording.");
      }
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleToggleCheckbox = (index) => {
    onChange(toggleTaskCheckboxAtIndex(value || "", index));
  };

  const wordCount = value?.trim() ? value.trim().split(/\s+/).length : 0;
  const charCount = (value || "").length;

  if (readOnly) {
    return (
      <div className="p-4 border rounded-2xl border-base-content/10 bg-base-200/30">
        <MarkdownView value={value} readOnly />
      </div>
    );
  }

  const handleFormatAction = (id) => {
    switch (id) {
      case "heading":
        applyLinePrefix("## ");
        break;
      case "bold":
        applyWrap("**", "**", "bold");
        break;
      case "italic":
        applyWrap("*", "*", "italic");
        break;
      case "strike":
        applyWrap("~~", "~~", "text");
        break;
      case "inlineCode":
        applyWrap("`", "`", "code");
        break;
      case "codeBlock":
        applyWrap("\n```\n", "\n```\n", "code here");
        break;
      case "quote":
        applyLinePrefix("> ");
        break;
      case "ul":
        applyLinePrefix("- ");
        break;
      case "ol":
        applyLinePrefix("1. ");
        break;
      case "task":
        applyLinePrefix("- [ ] ");
        break;
      case "link":
        applyWrap("[", "](https://)", "link");
        break;
      case "hr":
        insertSnippet("\n\n---\n\n");
        break;
      default:
        break;
    }
  };

  return (
    <div className="overflow-hidden border rounded-2xl border-base-content/15 bg-base-100/70">
      {/* Toolbar */}
      <div className="flex flex-col gap-2 px-2 py-2 border-b sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-2.5 border-base-content/10 bg-base-200/50">
        {/* Markdown Formatting Buttons — single scrollable strip on mobile */}
        <div className="flex items-center gap-0.5 overflow-x-auto no-scrollbar sm:flex-wrap -mx-0.5 px-0.5">
          {FORMAT_BUTTONS.map(({ id, label, icon }) => {
            const Icon = icon;
            return (
              <button
                key={id}
                type="button"
                onClick={() => handleFormatAction(id)}
                title={label}
                aria-label={label}
                disabled={viewMode === "preview"}
                className="flex items-center justify-center flex-shrink-0 w-8 h-8 transition-colors rounded-lg sm:w-7 sm:h-7 text-base-content/70 hover:text-base-content hover:bg-base-300/60 disabled:opacity-35"
              >
                <Icon className="w-4 h-4 sm:w-3.5 sm:h-3.5" />
              </button>
            );
          })}
        </div>

        {/* Voice + View Mode */}
        <div className="flex flex-wrap items-center justify-between w-full gap-2 sm:w-auto sm:justify-end">
          {/* Voice-to-Note */}
          <div className="flex flex-wrap items-center gap-2">
            {recording ? (
              <button
                type="button"
                onClick={stopRecording}
                className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-3 sm:px-2.5 text-xs font-semibold text-white rounded-lg bg-error hover:bg-error/90 animate-pulse"
                aria-label="Stop recording"
              >
                <SquareIcon className="w-3 h-3 fill-current" />
                Stop {formatDuration(recordingSeconds)}
              </button>
            ) : (
              <button
                type="button"
                onClick={startRecording}
                disabled={transcribing}
                title="Record voice note"
                aria-label="Record voice note"
                className="inline-flex items-center gap-1.5 h-8 sm:h-7 px-3 sm:px-2.5 text-xs font-medium transition-colors border rounded-lg border-base-content/15 bg-base-100/80 hover:border-emerald-500/40 hover:text-emerald-500 disabled:opacity-50"
              >
                {transcribing ? (
                  <Loader2Icon className="w-3.5 h-3.5 animate-spin text-emerald-500" />
                ) : (
                  <MicIcon className="w-3.5 h-3.5" />
                )}
                <span>{transcribing ? "Transcribing..." : "Voice"}</span>
              </button>
            )}
            <span className="text-[11px] leading-snug text-base-content/55">
              Don&apos;t use AI tools on sensitive or personal information.
            </span>
          </div>

          {/* View Mode Switcher */}
          <div className="inline-flex items-center p-0.5 border rounded-lg border-base-content/10 bg-base-100/80">
            <button
              type="button"
              onClick={() => setViewMode("write")}
              title="Write"
              aria-label="Write mode"
              className={`inline-flex items-center gap-1 px-2.5 sm:px-2 h-7 sm:h-6 text-xs font-medium rounded-md transition-colors ${
                viewMode === "write"
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "text-base-content/60 hover:text-base-content"
              }`}
            >
              <PenLineIcon className="w-3 h-3" />
              <span>Write</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("split")}
              title="Split view"
              aria-label="Split view"
              className={`hidden md:inline-flex items-center gap-1 px-2 h-6 text-xs font-medium rounded-md transition-colors ${
                viewMode === "split"
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "text-base-content/60 hover:text-base-content"
              }`}
            >
              <Columns2Icon className="w-3 h-3" />
              <span className="hidden lg:inline">Split</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("preview")}
              title="Preview"
              aria-label="Preview mode"
              className={`inline-flex items-center gap-1 px-2.5 sm:px-2 h-7 sm:h-6 text-xs font-medium rounded-md transition-colors ${
                viewMode === "preview"
                  ? "bg-emerald-500/15 text-emerald-500"
                  : "text-base-content/60 hover:text-base-content"
              }`}
            >
              <EyeIcon className="w-3 h-3" />
              <span>Preview</span>
            </button>
          </div>
        </div>
      </div>

      {/* Transcribing Progress Bar */}
      {transcribing && (
        <div className="px-3 py-2 space-y-1.5 border-b border-base-content/10 bg-emerald-500/5 mv-slide-down" role="status" aria-live="polite">
          <div className="relative w-full h-1 overflow-hidden rounded-full bg-emerald-500/15">
            <div className="absolute inset-0 w-full h-full rounded-full bg-gradient-to-r from-emerald-500 via-teal-400 to-emerald-500 ai-progress-bar" />
          </div>
          <p className="text-xs text-base-content/65">
            Transcribing voice note with Gemini...
          </p>
        </div>
      )}

      {/* Editor Body */}
      <div
        className={`grid ${
          viewMode === "split" ? "grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-base-content/10" : "grid-cols-1"
        }`}
      >
        {(viewMode === "write" || viewMode === "split") && (
          <textarea
            ref={textareaRef}
            placeholder={placeholder}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            onKeyDown={handleKeyDown}
            className={`w-full ${minHeightClass} p-3 sm:p-4 text-base sm:text-sm md:text-base leading-relaxed font-mono bg-transparent border-none outline-none resize-y text-base-content placeholder:text-base-content/40 focus:outline-none focus:ring-0`}
          />
        )}

        {(viewMode === "preview" || viewMode === "split") && (
          <div key={viewMode} className={`${minHeightClass} p-4 overflow-y-auto mv-fade-in`}>
            <MarkdownView
              value={value}
              onToggleCheckbox={handleToggleCheckbox}
              readOnly={false}
            />
          </div>
        )}
      </div>

      {/* Footer Status */}
      <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 text-[11px] border-t border-base-content/10 bg-base-200/40 text-base-content/50">
        <span className="hidden sm:inline">Markdown supported · Ctrl+B bold · Ctrl+I italic · Ctrl+K link</span>
        <span className="inline sm:hidden">Markdown supported</span>
        <span>
          {wordCount} {wordCount === 1 ? "word" : "words"} · {charCount} chars
        </span>
      </div>
    </div>
  );
}

import { formatDate } from "./utils.js";

export const toSafeFilename = (title = "", fallback = "mindvault-note") => {
  const cleaned = String(title || "")
    .trim()
    .toLowerCase()
    .replace(/[<>:"/\\|?*]+/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60)
    .replace(/-+$/g, "");

  return cleaned || fallback;
};

export const buildMarkdownExport = (note) => {
  if (!note) return "";
  const title = (note.title || "Untitled Note").trim();
  const tags = Array.isArray(note.tags) ? note.tags.filter(Boolean) : [];
  const rawDate = note.updatedAt || note.createdAt;
  const dateLabel = rawDate ? formatDate(new Date(rawDate)) : "";

  const metaParts = [];
  if (dateLabel) metaParts.push(`Updated: ${dateLabel}`);
  if (tags.length > 0) metaParts.push(`Tags: ${tags.map((t) => `#${t}`).join(" ")}`);

  const lines = [`# ${title}`];
  if (metaParts.length > 0) {
    lines.push("", `> ${metaParts.join(" · ")}`);
  }
  lines.push("", String(note.content || "").trimEnd());

  const attachments = Array.isArray(note.attachments)
    ? note.attachments.filter((att) => att && typeof att.url === "string" && att.url.trim())
    : [];
  if (attachments.length > 0) {
    const safeAlt = title.replace(/[[\]]/g, "");
    lines.push("", "## Attachments", "");
    attachments.forEach((att, idx) => {
      const label = attachments.length === 1 ? safeAlt : `${safeAlt} (${idx + 1})`;
      lines.push(`![${label}](${att.url.trim()})`, "");
    });
  }

  return `${lines.join("\n").trimEnd()}\n`;
};

export const downloadNoteAsMarkdown = (note) => {
  const markdown = buildMarkdownExport(note);
  const filename = `${toSafeFilename(note?.title)}.md`;
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);

  return filename;
};

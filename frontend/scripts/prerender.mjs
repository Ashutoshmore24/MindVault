import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  LANDING_BENTO_FEATURES,
  LANDING_FAQ,
  LANDING_META,
  LANDING_SECURITY,
  LANDING_SHOWCASES,
  LANDING_STEPS,
} from "../src/data/landingContent.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distIndexPath = path.resolve(__dirname, "../dist/index.html");

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const faqJsonLd = {
  "@context": "https://schema.org",
  "@type": "FAQPage",
  mainEntity: LANDING_FAQ.map((item) => ({
    "@type": "Question",
    name: item.question,
    acceptedAnswer: {
      "@type": "Answer",
      text: item.answer,
    },
  })),
};

const bentoHtml = LANDING_BENTO_FEATURES.map(
  (f) =>
    `<article style="padding:20px;border:1px solid #1e293b;border-radius:16px;background:#0d1424;">
      <h3 style="margin:0 0 8px;font-size:18px;font-weight:700;color:#f8fafc;">${escapeHtml(f.title)}</h3>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#94a3b8;">${escapeHtml(f.description)}</p>
    </article>`
).join("\n");

const showcasesHtml = LANDING_SHOWCASES.map(
  (s) =>
    `<article style="margin:32px 0;display:grid;gap:20px;">
      <div>
        <h3 style="margin:0 0 8px;font-size:24px;font-weight:800;color:#f8fafc;">${escapeHtml(s.title)}</h3>
        <p style="margin:0 0 12px;font-size:15px;line-height:1.6;color:#94a3b8;">${escapeHtml(s.description)}</p>
        <ul style="padding-left:20px;color:#cbd5e1;font-size:14px;line-height:1.6;">
          ${s.bullets.map((b) => `<li>${escapeHtml(b)}</li>`).join("")}
        </ul>
      </div>
      <img src="${escapeHtml(s.image)}" alt="${escapeHtml(s.alt)}" width="${s.width}" height="${s.height}" loading="lazy" style="max-width:100%;height:auto;border-radius:16px;border:1px solid #1e293b;" />
    </article>`
).join("\n");

const stepsHtml = LANDING_STEPS.map(
  (step) =>
    `<article style="padding:20px;border:1px solid #1e293b;border-radius:16px;background:#0d1424;">
      <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:#a78bfa;">Step ${escapeHtml(step.number)}</p>
      <h3 style="margin:0 0 8px;font-size:20px;font-weight:700;color:#f8fafc;">${escapeHtml(step.title)}</h3>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#94a3b8;">${escapeHtml(step.description)}</p>
    </article>`
).join("\n");

const securityHtml = LANDING_SECURITY.map(
  (item) =>
    `<article style="padding:16px;border:1px solid #1e293b;border-radius:14px;background:#0d1424;">
      <h3 style="margin:0 0 6px;font-size:15px;font-weight:700;color:#f8fafc;">${escapeHtml(item.title)}</h3>
      <p style="margin:0;font-size:13px;line-height:1.6;color:#94a3b8;">${escapeHtml(item.description)}</p>
    </article>`
).join("\n");

const faqHtml = LANDING_FAQ.map(
  (item) =>
    `<details style="padding:16px;border:1px solid #1e293b;border-radius:14px;background:#0d1424;margin-bottom:10px;">
      <summary style="cursor:pointer;font-weight:600;color:#f8fafc;">${escapeHtml(item.question)}</summary>
      <p style="margin:10px 0 0;font-size:14px;line-height:1.6;color:#94a3b8;">${escapeHtml(item.answer)}</p>
    </details>`
).join("\n");

const prerenderedHtml = `
<div style="min-height:100vh;background:#060913;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;">
  <header style="border-bottom:1px solid rgba(255,255,255,0.1);padding:16px 24px;">
    <div style="max-width:1152px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;">
      <a href="/" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:#f8fafc;font-weight:800;font-size:20px;">
        <img src="/mindvault_logo.webp" alt="MindVault logo" width="36" height="36" style="border-radius:10px;" />
        <span>MindVault</span>
      </a>
      <nav aria-label="Primary navigation" style="display:flex;gap:16px;align-items:center;">
        <a href="/login" style="color:#cbd5e1;text-decoration:none;font-size:14px;">Sign In</a>
        <a href="/login?mode=signup" style="background:linear-gradient(135deg,#7c3aed,#2563eb);color:#ffffff;padding:8px 16px;border-radius:10px;text-decoration:none;font-size:14px;font-weight:600;">Sign Up</a>
      </nav>
    </div>
  </header>
  <main style="max-width:1152px;margin:0 auto;padding:48px 24px;">
    <section style="text-align:center;max-width:860px;margin:0 auto;">
      <h1 style="margin:0 0 16px;font-size:46px;line-height:1.1;font-weight:800;color:#f8fafc;">${escapeHtml(LANDING_META.headline)}</h1>
      <p style="margin:0 auto 24px;max-width:640px;font-size:18px;line-height:1.6;color:#94a3b8;">${escapeHtml(LANDING_META.subheadline)}</p>
      <p>
        <a href="/login?mode=signup" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#ffffff;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:600;margin:0 8px 8px;">Create Free Account</a>
        <a href="/login" style="display:inline-block;border:1px solid #334155;color:#f8fafc;padding:12px 24px;border-radius:12px;text-decoration:none;font-weight:600;margin:0 8px 8px;">Sign In to Vault</a>
      </p>
      <img src="/screenshots/dashboard.webp" alt="MindVault dark-theme dashboard displaying pinned study plan and side project notes, AI summary badges, search bar, and editorial cover images" width="1920" height="1200" style="margin-top:32px;max-width:100%;height:auto;border-radius:20px;border:1px solid rgba(255,255,255,0.12);" />
    </section>
    <section id="features" style="padding-top:64px;">
      <h2 style="margin:0 0 24px;font-size:32px;font-weight:800;color:#f8fafc;text-align:center;">Everything your notes need, nothing they don't</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:16px;">${bentoHtml}</div>
    </section>
    <section id="showcase" style="padding-top:64px;">
      <h2 style="margin:0 0 24px;font-size:32px;font-weight:800;color:#f8fafc;text-align:center;">Real screens from the workspace</h2>
      ${showcasesHtml}
    </section>
    <section id="how-it-works" style="padding-top:64px;">
      <h2 style="margin:0 0 24px;font-size:32px;font-weight:800;color:#f8fafc;text-align:center;">Capture, organize, find</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:16px;">${stepsHtml}</div>
    </section>
    <section id="security" style="padding-top:64px;">
      <h2 style="margin:0 0 20px;font-size:32px;font-weight:800;color:#f8fafc;">Built to keep your account and notes protected</h2>
      <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:14px;">${securityHtml}</div>
    </section>
    <section id="faq" style="padding-top:64px;max-width:768px;margin:0 auto;">
      <h2 style="margin:0 0 20px;font-size:32px;font-weight:800;color:#f8fafc;text-align:center;">Frequently asked questions</h2>
      ${faqHtml}
    </section>
    <section style="padding:64px 24px;text-align:center;">
      <h2 style="margin:0 0 12px;font-size:32px;font-weight:800;color:#f8fafc;">Ready to build your MindVault?</h2>
      <p style="margin:0 auto 20px;max-width:560px;font-size:16px;color:#94a3b8;">Create your free account in seconds and start organizing Markdown notes, voice memos, images, and AI summaries in one place.</p>
      <a href="/login?mode=signup" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#ffffff;padding:12px 28px;border-radius:12px;text-decoration:none;font-weight:600;">Create Free Account</a>
    </section>
  </main>
  <footer style="border-top:1px solid rgba(255,255,255,0.1);padding:24px;text-align:center;font-size:13px;color:#94a3b8;">
    &copy; ${new Date().getFullYear()} MindVault. Capture. Organize. Remember.
  </footer>
</div>`.trim();

let html = fs.readFileSync(distIndexPath, "utf8");
const target = '<div id="root"></div>';

if (!html.includes(target)) {
  throw new Error('Could not find <div id="root"></div> in dist/index.html for pre-rendering.');
}

// Replace root markup
html = html.replace(target, `<div id="root">${prerenderedHtml}</div>`);

// Inject FAQPage JSON-LD generated from the exact same LANDING_FAQ array
const faqScriptTag = `<script type="application/ld+json" id="faq-json-ld">${JSON.stringify(faqJsonLd)}</script>`;
if (html.includes('id="faq-json-ld"')) {
  html = html.replace(/<script type="application\/ld\+json" id="faq-json-ld">[\s\S]*?<\/script>/, faqScriptTag);
} else {
  html = html.replace("</head>", `  ${faqScriptTag}\n  </head>`);
}

fs.writeFileSync(distIndexPath, html, "utf8");
console.log("Pre-rendered full Vault landing page + FAQPage JSON-LD into dist/index.html");

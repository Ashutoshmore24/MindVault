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
import {
  PRIVACY_META,
  PRIVACY_SECTIONS,
  SITE_INFO,
  isValidEmailPlaceholderResolved,
} from "../src/data/privacyContent.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distDir = path.resolve(__dirname, "../dist");
const distIndexPath = path.join(distDir, "index.html");
const distPrivacyDir = path.join(distDir, "privacy");
const distPrivacyPath = path.join(distPrivacyDir, "index.html");

const escapeHtml = (value = "") =>
  String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

const currentYear = new Date().getFullYear();
const hasRealEmail = isValidEmailPlaceholderResolved(SITE_INFO.contactEmail);

const renderFooterHtml = () => {
  const emailMarkup = hasRealEmail
    ? `<a href="mailto:${escapeHtml(SITE_INFO.contactEmail)}" style="color:#94a3b8;text-decoration:none;">${escapeHtml(SITE_INFO.contactEmail)}</a>`
    : `<span style="color:#94a3b8;">${escapeHtml(SITE_INFO.contactEmail)}</span>`;

  return `
  <footer style="border-top:1px solid rgba(255,255,255,0.1);padding:40px 24px;color:#94a3b8;font-size:13px;background:#060913;">
    <div style="max-width:1152px;margin:0 auto;display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:24px;">
      <div>
        <a href="/" style="display:inline-flex;align-items:center;gap:8px;text-decoration:none;color:#f8fafc;font-weight:800;font-size:16px;">
          <img src="/mindvault_logo.webp" alt="MindVault logo" width="28" height="28" style="border-radius:8px;" />
          <span>MindVault</span>
        </a>
        <p style="margin:10px 0 0;line-height:1.6;">${escapeHtml(SITE_INFO.tagline)} A fast, Markdown-first note-taking workspace with voice notes, Gemini AI tools, and typo-tolerant search.</p>
      </div>
      <nav aria-label="Product links">
        <h2 style="margin:0 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#e2e8f0;">Product</h2>
        <ul style="list-style:none;padding:0;margin:0;line-height:2;">
          <li><a href="/#features" style="color:#94a3b8;text-decoration:none;">Features</a></li>
          <li><a href="/#how-it-works" style="color:#94a3b8;text-decoration:none;">How it works</a></li>
          <li><a href="/#faq" style="color:#94a3b8;text-decoration:none;">FAQ</a></li>
          <li><a href="/#contact" style="color:#94a3b8;text-decoration:none;">Contact</a></li>
        </ul>
      </nav>
      <nav aria-label="Account links">
        <h2 style="margin:0 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#e2e8f0;">Account</h2>
        <ul style="list-style:none;padding:0;margin:0;line-height:2;">
          <li><a href="/login" style="color:#94a3b8;text-decoration:none;">Sign In</a></li>
          <li><a href="/login?mode=signup" style="color:#94a3b8;text-decoration:none;">Sign Up</a></li>
        </ul>
      </nav>
      <nav aria-label="Legal links">
        <h2 style="margin:0 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#e2e8f0;">Legal</h2>
        <ul style="list-style:none;padding:0;margin:0;line-height:2;">
          <li><a href="/privacy" style="color:#94a3b8;text-decoration:none;">Privacy Policy</a></li>
        </ul>
      </nav>
      <nav aria-label="Connect links">
        <h2 style="margin:0 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#e2e8f0;">Connect</h2>
        <ul style="list-style:none;padding:0;margin:0;line-height:2;">
          <li><a href="${escapeHtml(SITE_INFO.githubUrl)}" target="_blank" rel="noopener noreferrer" style="color:#94a3b8;text-decoration:none;">GitHub</a></li>
          <li><a href="${escapeHtml(SITE_INFO.feedbackUrl)}" target="_blank" rel="noopener noreferrer" style="color:#94a3b8;text-decoration:none;">Feedback</a></li>
          <li>${emailMarkup}</li>
        </ul>
      </nav>
    </div>
    <div style="max-width:1152px;margin:28px auto 0;padding-top:20px;border-top:1px solid rgba(255,255,255,0.08);display:flex;flex-wrap:wrap;justify-content:space-between;gap:8px;font-size:12px;color:#64748b;">
      <span>&copy; ${currentYear} ${escapeHtml(SITE_INFO.name)}. ${escapeHtml(SITE_INFO.tagline)}</span>
      <span>Built with transparency—no ads or tracking cookies.</span>
    </div>
  </footer>`;
};

const baseTemplate = fs.readFileSync(distIndexPath, "utf8");
const rootTarget = '<div id="root"></div>';

if (!baseTemplate.includes(rootTarget)) {
  throw new Error('Could not find <div id="root"></div> in dist/index.html for pre-rendering.');
}

// =========================================================
// 1. Pre-render Landing Page (/) -> dist/index.html
// =========================================================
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

const landingPrerenderedHtml = `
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
    <section id="contact" style="padding-top:64px;max-width:768px;margin:0 auto;text-align:center;">
      <h2 style="margin:0 0 12px;font-size:32px;font-weight:800;color:#f8fafc;">Have a question? Get in touch.</h2>
      <p style="margin:0 auto;max-width:560px;font-size:15px;line-height:1.6;color:#94a3b8;">Use the contact form on this page (delivered via Web3Forms) to send a query, report a bug, or share feedback.</p>
    </section>
    <section style="padding:64px 24px;text-align:center;">
      <h2 style="margin:0 0 12px;font-size:32px;font-weight:800;color:#f8fafc;">Ready to build your MindVault?</h2>
      <p style="margin:0 auto 20px;max-width:560px;font-size:16px;color:#94a3b8;">Create your free account in seconds and start organizing Markdown notes, voice memos, images, and AI summaries in one place.</p>
      <a href="/login?mode=signup" style="display:inline-block;background:linear-gradient(135deg,#7c3aed,#2563eb);color:#ffffff;padding:12px 28px;border-radius:12px;text-decoration:none;font-weight:600;">Create Free Account</a>
    </section>
  </main>
  ${renderFooterHtml()}
</div>`.trim();

let landingHtml = baseTemplate.replace(rootTarget, `<div id="root">${landingPrerenderedHtml}</div>`);
const faqScriptTag = `<script type="application/ld+json" id="faq-json-ld">${JSON.stringify(faqJsonLd)}</script>`;
if (landingHtml.includes('id="faq-json-ld"')) {
  landingHtml = landingHtml.replace(/<script type="application\/ld\+json" id="faq-json-ld">[\s\S]*?<\/script>/, faqScriptTag);
} else {
  landingHtml = landingHtml.replace("</head>", `  ${faqScriptTag}\n  </head>`);
}

fs.writeFileSync(distIndexPath, landingHtml, "utf8");
console.log("Pre-rendered full Vault landing page + FAQPage JSON-LD into dist/index.html");

// =========================================================
// 2. Pre-render Privacy Policy (/privacy) -> dist/privacy/index.html
// =========================================================
const renderPrivacyBlock = (block) => {
  if (block.type === "p") {
    return `<p style="margin:0 0 12px;line-height:1.7;color:#cbd5e1;">${escapeHtml(block.text)}</p>`;
  }
  if (block.type === "ul") {
    return `<ul style="margin:0 0 12px;padding-left:20px;line-height:1.7;color:#cbd5e1;">${block.items
      .map((item) => `<li style="margin-bottom:6px;">${escapeHtml(item)}</li>`)
      .join("")}</ul>`;
  }
  if (block.type === "table") {
    const thead = block.headers
      .map(
        (h) =>
          `<th style="text-align:left;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,0.12);color:#f1f5f9;">${escapeHtml(h)}</th>`
      )
      .join("");
    const tbody = block.rows
      .map(
        (row) =>
          `<tr>${row
            .map(
              (cell, cIdx) =>
                `<td style="vertical-align:top;padding:10px 12px;border-bottom:1px solid rgba(255,255,255,0.08);line-height:1.6;color:${cIdx === 0 ? "#f8fafc" : "#cbd5e1"};font-weight:${cIdx === 0 ? "600" : "400"};">${escapeHtml(cell)}</td>`
            )
            .join("")}</tr>`
      )
      .join("");
    return `<div style="overflow-x:auto;margin:12px 0;border:1px solid rgba(255,255,255,0.12);border-radius:12px;"><table style="width:100%;border-collapse:collapse;font-size:14px;"><thead><tr>${thead}</tr></thead><tbody>${tbody}</tbody></table></div>`;
  }
  if (block.type === "callout") {
    return `<div style="margin:12px 0;padding:14px 16px;border:1px solid rgba(245,158,11,0.35);border-radius:12px;background:rgba(245,158,11,0.1);color:#fde68a;font-size:14px;line-height:1.6;"><strong>${escapeHtml(block.title)}:</strong> ${escapeHtml(block.text)}</div>`;
  }
  if (block.type === "contact") {
    const emailPart = hasRealEmail
      ? `<a href="mailto:${escapeHtml(block.email)}" style="color:#a78bfa;font-weight:600;">${escapeHtml(block.email)}</a>`
      : `<strong>${escapeHtml(block.email)}</strong>`;
    return `<p style="margin:0;line-height:1.7;color:#cbd5e1;">${escapeHtml(block.prefix)}${emailPart}</p>`;
  }
  return "";
};

const tocHtml = PRIVACY_SECTIONS.map(
  (s, idx) =>
    `<li style="margin-bottom:6px;"><a href="#${escapeHtml(s.id)}" style="color:#a78bfa;text-decoration:none;">${String(idx + 1).padStart(2, "0")}. ${escapeHtml(s.title)}</a></li>`
).join("\n");

const privacySectionsHtml = PRIVACY_SECTIONS.map(
  (s, idx) =>
    `<section id="${escapeHtml(s.id)}" style="margin-bottom:24px;padding:24px;border:1px solid rgba(255,255,255,0.1);border-radius:16px;background:#0d1424;">
      <h2 style="margin:0 0 12px;font-size:22px;font-weight:700;color:#f8fafc;">${String(idx + 1).padStart(2, "0")}. ${escapeHtml(s.title)}</h2>
      ${s.blocks.map(renderPrivacyBlock).join("\n")}
    </section>`
).join("\n");

const privacyPrerenderedHtml = `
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
  <main style="max-width:960px;margin:0 auto;padding:48px 24px;">
    <p style="margin:0 0 12px;"><a href="/" style="color:#94a3b8;text-decoration:none;font-size:14px;">&larr; Back to home</a></p>
    <p style="margin:0 0 12px;font-size:13px;font-weight:600;color:#6ee7b7;">Last updated: ${escapeHtml(PRIVACY_META.lastUpdated)}</p>
    <h1 style="margin:0 0 16px;font-size:40px;line-height:1.15;font-weight:800;color:#f8fafc;">Privacy Policy</h1>
    <p style="margin:0 0 28px;font-size:16px;line-height:1.65;color:#94a3b8;">${escapeHtml(PRIVACY_META.intro)}</p>
    <nav aria-label="Table of contents" style="margin-bottom:28px;padding:20px;border:1px solid rgba(255,255,255,0.1);border-radius:16px;background:#0d1424;">
      <h2 style="margin:0 0 10px;font-size:12px;text-transform:uppercase;letter-spacing:0.08em;color:#e2e8f0;">Table of contents</h2>
      <ol style="margin:0;padding-left:0;list-style:none;font-size:14px;">${tocHtml}</ol>
    </nav>
    <article>${privacySectionsHtml}</article>
  </main>
  ${renderFooterHtml()}
</div>`.trim();

const escTitle = escapeHtml(PRIVACY_META.title);
const escDesc = escapeHtml(PRIVACY_META.description);
const escCanonical = escapeHtml(PRIVACY_META.canonical);

let privacyHtml = baseTemplate
  .replace(/<title>[\s\S]*?<\/title>/, `<title>${escTitle}</title>`)
  .replace(
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="description" content="${escDesc}" />`
  )
  .replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${escCanonical}" />`
  )
  .replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${escCanonical}" />`
  )
  .replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${escTitle}" />`
  )
  .replace(
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:description" content="${escDesc}" />`
  )
  .replace(
    /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:url" content="${escCanonical}" />`
  )
  .replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${escTitle}" />`
  )
  .replace(
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="twitter:description" content="${escDesc}" />`
  )
  .replace(/\s*<!-- Structured Data \(JSON-LD\) -->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, "")
  .replace(rootTarget, `<div id="root">${privacyPrerenderedHtml}</div>`);

fs.mkdirSync(distPrivacyDir, { recursive: true });
fs.writeFileSync(distPrivacyPath, privacyHtml, "utf8");
console.log("Pre-rendered Privacy Policy page into dist/privacy/index.html");

// =========================================================
// 3. Pre-render Sign In / Sign Up (/login) -> dist/login/index.html
// =========================================================
const LOGIN_META = {
  title: "Sign In — MindVault",
  description:
    "Sign in or create your free MindVault account to capture notes, record voice memos, summarize with AI, and search instantly.",
  canonical: "https://mindvault-0kwn.onrender.com/login",
};

const loginPrerenderedHtml = `
<div style="min-height:100vh;background:#060913;color:#f1f5f9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;display:flex;flex-direction:column;">
  <header style="border-bottom:1px solid rgba(255,255,255,0.1);padding:16px 24px;">
    <div style="max-width:1152px;margin:0 auto;display:flex;align-items:center;justify-content:space-between;">
      <a href="/" style="display:flex;align-items:center;gap:10px;text-decoration:none;color:#f8fafc;font-weight:800;font-size:20px;">
        <img src="/mindvault_logo.webp" alt="MindVault logo" width="36" height="36" style="border-radius:10px;" />
        <span>MindVault</span>
      </a>
      <nav aria-label="Primary navigation" style="display:flex;gap:16px;align-items:center;">
        <a href="/privacy" style="color:#cbd5e1;text-decoration:none;font-size:14px;">Privacy Policy</a>
        <a href="/" style="color:#cbd5e1;text-decoration:none;font-size:14px;">Home</a>
      </nav>
    </div>
  </header>
  <main style="flex:1;max-width:560px;margin:0 auto;padding:64px 24px;text-align:center;">
    <h1 style="margin:0 0 14px;font-size:36px;line-height:1.15;font-weight:800;color:#f8fafc;">Sign in to MindVault</h1>
    <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#94a3b8;">${escapeHtml(LOGIN_META.description)}</p>
    <p style="margin:0;font-size:14px;color:#94a3b8;">Enable JavaScript to sign in with email and password, Google, or GitHub. Review our <a href="/privacy" style="color:#a78bfa;">Privacy Policy</a>.</p>
  </main>
  ${renderFooterHtml()}
</div>`.trim();

const escLoginTitle = escapeHtml(LOGIN_META.title);
const escLoginDesc = escapeHtml(LOGIN_META.description);
const escLoginCanonical = escapeHtml(LOGIN_META.canonical);

const loginHtml = baseTemplate
  .replace(/<title>[\s\S]*?<\/title>/, `<title>${escLoginTitle}</title>`)
  .replace(
    /<meta\s+name="description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="description" content="${escLoginDesc}" />`
  )
  .replace(
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/>/,
    `<link rel="canonical" href="${escLoginCanonical}" />`
  )
  .replace(
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:url" content="${escLoginCanonical}" />`
  )
  .replace(
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/>/,
    `<meta property="og:title" content="${escLoginTitle}" />`
  )
  .replace(
    /<meta\s+property="og:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta property="og:description" content="${escLoginDesc}" />`
  )
  .replace(
    /<meta\s+name="twitter:url"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:url" content="${escLoginCanonical}" />`
  )
  .replace(
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/>/,
    `<meta name="twitter:title" content="${escLoginTitle}" />`
  )
  .replace(
    /<meta\s+name="twitter:description"\s+content="[\s\S]*?"\s*\/>/,
    `<meta name="twitter:description" content="${escLoginDesc}" />`
  )
  .replace(/\s*<!-- Structured Data \(JSON-LD\) -->\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, "")
  .replace(rootTarget, `<div id="root">${loginPrerenderedHtml}</div>`);

const distLoginDir = path.join(distDir, "login");
const distLoginPath = path.join(distLoginDir, "index.html");
fs.mkdirSync(distLoginDir, { recursive: true });
fs.writeFileSync(distLoginPath, loginHtml, "utf8");
console.log("Pre-rendered Login page into dist/login/index.html");

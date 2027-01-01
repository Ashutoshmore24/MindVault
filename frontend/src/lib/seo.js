import { useEffect } from "react";

export const SITE_URL = "https://mindvault-0kwn.onrender.com";

const setMetaTag = (attr, key, content) => {
  if (!content) return;
  let tag = document.querySelector(`meta[${attr}="${key}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute(attr, key);
    document.head.appendChild(tag);
  }
  tag.setAttribute("content", content);
};

const setCanonicalLink = (href) => {
  if (!href) return;
  let link = document.querySelector('link[rel="canonical"]');
  if (!link) {
    link = document.createElement("link");
    link.setAttribute("rel", "canonical");
    document.head.appendChild(link);
  }
  link.setAttribute("href", href);
};

export function useDocumentSeo({
  title,
  description,
  robots = "index, follow",
  canonical,
}) {
  useEffect(() => {
    if (title) {
      document.title = title;
      setMetaTag("property", "og:title", title);
      setMetaTag("name", "twitter:title", title);
    }
    if (description) {
      setMetaTag("name", "description", description);
      setMetaTag("property", "og:description", description);
      setMetaTag("name", "twitter:description", description);
    }
    if (robots) setMetaTag("name", "robots", robots);
    if (canonical) {
      setCanonicalLink(canonical);
      setMetaTag("property", "og:url", canonical);
      setMetaTag("name", "twitter:url", canonical);
    }
  }, [title, description, robots, canonical]);
}

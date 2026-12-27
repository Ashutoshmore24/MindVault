import { useEffect } from "react";

export const SITE_URL = "https://mindvault-0kwn.onrender.com";

const setMetaTag = (name, content) => {
  if (!content) return;
  let tag = document.querySelector(`meta[name="${name}"]`);
  if (!tag) {
    tag = document.createElement("meta");
    tag.setAttribute("name", name);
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
    if (title) document.title = title;
    if (description) setMetaTag("description", description);
    if (robots) setMetaTag("robots", robots);
    if (canonical) setCanonicalLink(canonical);
  }, [title, description, robots, canonical]);
}

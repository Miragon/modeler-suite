/** What a search engine or a link preview reads of the opened page's head. */
export interface DiscoverabilityFacts {
  title: string;
  /** The `content` of every `<meta name|property>`, by its name; a repeated name lists each. */
  metas: Readonly<Record<string, readonly string[]>>;
  /** The `href` of every `<link rel="canonical">`. */
  canonicals: readonly string[];
  /** The text of every `<script type="application/ld+json">`. */
  jsonLd: readonly string[];
}

/** Runs in the page: no import reaches it, so it uses nothing but the DOM. */
export const discoverabilityProbe = (_: null): DiscoverabilityFacts => {
  const metas: Record<string, string[]> = {};
  for (const meta of document.head.querySelectorAll("meta[name], meta[property]")) {
    const key = meta.getAttribute("name") ?? meta.getAttribute("property") ?? "";
    (metas[key] ??= []).push(meta.getAttribute("content") ?? "");
  }
  return {
    title: document.title,
    metas,
    canonicals: [...document.head.querySelectorAll('link[rel="canonical"]')].map(
      (link) => link.getAttribute("href") ?? "",
    ),
    jsonLd: [...document.querySelectorAll('script[type="application/ld+json"]')].map(
      (script) => script.textContent ?? "",
    ),
  };
};

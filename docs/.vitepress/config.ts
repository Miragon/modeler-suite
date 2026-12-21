// The docs site, built with the Miragon docs kit (@miragon/docs-starter). The kit sets
// everything else: base from DOCS_BASE, theme, colours light and dark, GitHub anchors, Mermaid,
// search, the legal row.
import { readFileSync } from "node:fs";
import { posix } from "node:path";
import type MarkdownIt from "markdown-it";
import type { PageData } from "vitepress";
import { miragonDocs } from "@miragon/docs-starter";
// The listing's own module, from source: the docs install no workspace package, and this module
// imports nothing, so a modeler page describes its app as the app's head does.
import {
  ListingMarkup,
  parseWebListing,
} from "../../packages/shell/src/core/web-listing/listing.ts";

const repositoryBlobUrl = "https://github.com/Miragon/modeler-suite/blob/main/";

function linkRepositoryFilesOutsideDocsToGitHub(markdown: MarkdownIt) {
  markdown.core.ruler.push("repository-links", (state) => {
    const pageDirectory = posix.dirname(`docs/${state.env.relativePath}`);
    for (const inlineToken of state.tokens) {
      for (const token of inlineToken.children ?? []) {
        const href = token.type === "link_open" ? token.attrGet("href") : null;
        if (!href || /^[a-z]+:|^#|^\//.test(href)) continue;
        const repositoryPath = posix.normalize(posix.join(pageDirectory, href));
        if (!repositoryPath.startsWith("docs/"))
          token.attrSet("href", repositoryBlobUrl + repositoryPath);
      }
    }
  });
}

/**
 * A modeler page's `SoftwareApplication` JSON-LD, built from the listing in
 * `modelers/<modeler>/package.json` that the modeler's web app writes into its own head. The kit
 * adds a `WebSite` one to every page.
 */
function describeModelerApp(pageData: PageData): void {
  const modeler = /^modelers\/([a-z0-9-]+)\.md$/.exec(pageData.relativePath)?.[1];
  if (modeler === undefined) return;
  const manifest = JSON.parse(
    readFileSync(new URL(`../../modelers/${modeler}/package.json`, import.meta.url), "utf8"),
  ) as { modelerSuite: { listing: unknown } };
  const json = JSON.stringify(
    new ListingMarkup(parseWebListing(manifest.modelerSuite.listing)).softwareApplication(),
  );
  pageData.frontmatter.head = [
    ...(pageData.frontmatter.head ?? []),
    // VitePress writes a script's content raw: "<" escaped, so no value ends it.
    ["script", { type: "application/ld+json" }, json.replace(/</g, "\\u003c")],
  ];
}

const modelers = [
  { text: "Business Model Canvas", link: "/modelers/business-model-canvas" },
  { text: "Value Chain", link: "/modelers/value-chain" },
  { text: "Wardley Maps", link: "/modelers/wardley-maps" },
  { text: "Event Storming", link: "/modelers/event-storming" },
  { text: "Context Maps", link: "/modelers/context-maps" },
  { text: "Team Topologies", link: "/modelers/team-topologies" },
  { text: "C4 model", link: "/modelers/c4" },
];

const modelersWithFormat = modelers.map((modeler) => ({
  ...modeler,
  collapsed: true,
  items: [{ text: "File format", link: `${modeler.link}/format` }],
}));

const kit = miragonDocs({
  repo: "Miragon/modeler-suite",
  siteUrl: "https://miragon.github.io",
  title: "Miragon Modeler Suite",
  description:
    "Seven modelers for strategy and architecture notations: draw on a canvas in your browser, VS Code, Orca or your own app, and commit plain text.",
  footerMessage: "Released under the MIT License.",
  srcExclude: ["assets/**"],
  markdown: {
    config: linkRepositoryFilesOutsideDocsToGitHub,
    // A format page tags its examples with the format, and the modelers' tests parse every block
    // with that tag. Shiki knows none of these formats: the text formats show as plain text, the
    // others borrow the language they are written in.
    languages: ["owm", "storm", "cml", "structurizr"].map((name) => ({
      name,
      scopeName: `text.${name}`,
      patterns: [],
      repository: {},
    })),
    languageAlias: { tt: "json", cm: "json", vc: "json", bmc: "yaml" },
  },
  // Mermaid 12 wraps flowchart labels at 120px, and the page's paragraph line height cuts off the
  // last line of a wrapped label. 200px keeps them on the lines they had under Mermaid 11. It can
  // go once the kit's theme keeps Mermaid's line height for the label paragraphs.
  mermaid: { flowchart: { wrappingWidth: 200 } },
  nav: [
    { text: "Getting started", link: "/getting-started" },
    { text: "Examples", link: "/examples" },
    { text: "Modelers", items: modelers },
    { text: "Platform", link: "/platform/api" },
    { text: "More tools", link: "https://miragon.io/tools/" },
  ],
  sidebar: [
    {
      text: "Start",
      items: [
        { text: "Getting started", link: "/getting-started" },
        { text: "Examples", link: "/examples" },
      ],
    },
    { text: "Modelers", items: modelersWithFormat },
    {
      text: "Platform",
      items: [
        { text: "Modeler API", link: "/platform/api" },
        { text: "Modeler shell", link: "/platform/shell" },
        { text: "diagram-js kit", link: "/platform/diagram-js" },
        { text: "Shell implementation notes", link: "/shell/implementation-notes" },
      ],
    },
    {
      text: "Project",
      items: [
        { text: "Build from source", link: "/build-from-source" },
        { text: "CI and releases", link: "/ci-and-releases" },
        { text: "Architecture rules", link: "/architecture/rules" },
        { text: "Playbook: one modeler to the rules", link: "/architecture/playbook" },
      ],
    },
  ],
});

export default kit.then((config) => ({ ...config, transformPageData: describeModelerApp }));

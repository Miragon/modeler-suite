import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const DOCS_SITE = "https://miragon.github.io/modeler-suite/";

interface Listing {
  keywords: string[];
  docsUrl: string;
}

interface Manifest {
  name: string;
  private?: boolean;
  description?: string;
  keywords?: string[];
  homepage?: string;
  modelerSuite?: { listing?: Listing };
}

const readManifest = (path: string): Manifest => JSON.parse(readFileSync(path, "utf8")) as Manifest;

const modelers = readdirSync(join(ROOT, "modelers")).map((name) => {
  const root = join(ROOT, "modelers", name);
  const packagesRoot = join(root, "packages");
  const publicPackages = readdirSync(packagesRoot)
    .map((folder) => join(packagesRoot, folder, "package.json"))
    .filter((path) => existsSync(path))
    .map(readManifest)
    .filter((manifest) => manifest.private !== true);
  return {
    name,
    root,
    listing: readManifest(join(root, "package.json")).modelerSuite?.listing,
    extension: readManifest(join(root, "apps", "vscode", "package.json")),
    publicPackages,
  };
});

describe("the web apps' Netlify sites", () => {
  // A catch-all answers every path with index.html and 200: robots.txt, the sitemap and every
  // unknown path then read as soft 404s. Routing is hash-based, so no site needs one.
  it.each(modelers.filter((modeler) => existsSync(join(modeler.root, "netlify.toml"))))(
    "$name has no catch-all redirect to index.html",
    ({ root }) => {
      const toml = readFileSync(join(root, "netlify.toml"), "utf8");
      expect(toml).not.toMatch(/^\s*\[\[redirects\]\]/m);
    },
  );
});

describe("the listings against the packages and extensions", () => {
  it.each(modelers)("$name has a listing", ({ listing }) => {
    expect(listing?.keywords.length).toBeGreaterThan(0);
  });

  // The listing's first keyword is the notation, the term people search for.
  it.each(modelers)(
    "$name's extension description names its notation",
    ({ listing, extension }) => {
      const notation = listing!.keywords[0]!;
      expect(extension.description?.toLowerCase()).toContain(notation.toLowerCase());
    },
  );

  it.each(modelers)(
    "$name's public npm packages carry the notation as a keyword and link the docs",
    ({ listing, publicPackages }) => {
      for (const manifest of publicPackages) {
        expect(manifest.keywords, manifest.name).toContain(listing!.keywords[0]);
        if (listing!.docsUrl.startsWith(DOCS_SITE)) {
          expect(manifest.homepage, manifest.name).toBe(listing!.docsUrl);
        }
      }
    },
  );
});

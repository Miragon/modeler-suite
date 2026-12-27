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

// Every listing a store or registry shows names Miragon as its maker and points to its other
// tools, in a Credits section before the licence, as the `write-readme` skill of Miragon/skills
// sets it.
describe("Miragon as the maker of every published listing", () => {
  const MIRAGON = "https://miragon.io/";
  const BUILT_BY_MIRAGON = `Built and maintained by [Miragon](${MIRAGON}), a consultancy for process automation and software architecture.`;
  const LOOKING_FOR_MORE = `Looking for more? See [our other tools](${MIRAGON}tools/).`;

  // Every public workspace under packages/ and under each modeler's packages/: a new shared
  // package is held to it from the day it lands.
  const publicPackageFolders = [
    ...readdirSync(join(ROOT, "packages")).map((folder) => join(ROOT, "packages", folder)),
    ...modelers.flatMap(({ root }) =>
      readdirSync(join(root, "packages")).map((folder) => join(root, "packages", folder)),
    ),
  ].filter((folder) => {
    const path = join(folder, "package.json");
    return existsSync(path) && readManifest(path).private !== true;
  });

  const listingReadmes = [
    join(ROOT, "README.md"),
    join(ROOT, "extensions", "modeler-collection", "README.md"),
    ...publicPackageFolders.map((folder) => join(folder, "README.md")),
    ...modelers.flatMap(({ root }) => [
      join(root, "apps", "vscode", "README.md"),
      join(root, "apps", "orca", "README.md"),
    ]),
  ].filter((path) => existsSync(path));

  const orcaManifests = modelers
    .map(({ root }) => join(root, "apps", "orca", "orca-plugin.json"))
    .filter((path) => existsSync(path));

  const relative = (path: string) => path.slice(ROOT.length);

  it.each(publicPackageFolders.map(relative))("%s names Miragon GmbH as its author", (folder) => {
    const manifest = JSON.parse(readFileSync(join(ROOT, folder, "package.json"), "utf8")) as {
      author?: unknown;
    };
    expect(manifest.author).toEqual({ name: "Miragon GmbH", url: MIRAGON });
  });

  it.each(orcaManifests.map(relative))("%s names Miragon GmbH as its author", (path) => {
    const manifest = JSON.parse(readFileSync(join(ROOT, path), "utf8")) as { author?: unknown };
    expect(manifest.author).toEqual({ name: "Miragon GmbH", url: MIRAGON });
  });

  it.each(modelers)("$name's extension links its docs as homepage", ({ listing, extension }) => {
    expect(extension.homepage).toBe(listing!.docsUrl);
  });

  it.each(listingReadmes.map(relative))("%s credits Miragon before its licence", (path) => {
    const sections = readFileSync(join(ROOT, path), "utf8").split(/^## /m);
    const credits = sections.findIndex((section) => section.startsWith("Credits\n"));
    const licence = sections.findIndex((section) => /^Licen[cs]e/.test(section));
    const [built, more] = sections[credits]?.split("\n\n").slice(1) ?? [];
    expect(built?.slice(0, BUILT_BY_MIRAGON.length)).toBe(BUILT_BY_MIRAGON);
    expect(more?.trim()).toBe(LOOKING_FOR_MORE);
    expect(licence).toBe(credits + 1);
  });
});

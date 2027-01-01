import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { OxlintProbes } from "./support/oxlint-probes";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);

interface ModelerBoundaries {
  domFreePackages: string[];
}

interface ForbiddenRule {
  name: string;
  from: { path?: string; pathNot?: string };
  to: { path?: string; pathNot?: string };
}

const modelers = readdirSync(join(ROOT, "modelers")).map((name) => {
  const root = join(ROOT, "modelers", name);
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8")) as {
    modelerSuite: ModelerBoundaries;
  };
  const packageNames = readdirSync(join(root, "packages"))
    .filter((packageName) => existsSync(join(root, "packages", packageName, "package.json")))
    .sort();
  return { name, root, boundaries: manifest.modelerSuite, packageNames };
});

function dependsOnShell(modelerRoot: string, packageName: string) {
  const manifest = JSON.parse(
    readFileSync(join(modelerRoot, "packages", packageName, "package.json"), "utf8"),
  ) as Partial<Record<"dependencies" | "devDependencies" | "peerDependencies", object>>;
  return [manifest.dependencies, manifest.devDependencies, manifest.peerDependencies].some(
    (dependencies) => dependencies !== undefined && "@miragon/modeler-shell" in dependencies,
  );
}

const DOM_FREE_FORBIDDEN = [
  'import "diagram-js";',
  'import "diagram-js/lib/core";',
  'import "tiny-svg";',
  'import "min-dom";',
  'import "@miragon/modeler-shell";',
  "export const width = window.innerWidth;",
  "export const body = document.body;",
];
const CONTRACT_CODES = [
  'import { MODELER_API_VERSION } from "@miragon/modeler-api";',
  'import type { CollaborativeModeler } from "@miragon/modeler-api";',
];
const NOTATION_FORBIDDEN = [
  'import "diagram-js";',
  'import "@miragon/modeler-api/conformance";',
  "export const body = document.body;",
];
const NOTATION_CODES = [
  'import { ModelOutline } from "@miragon/modeler-api";',
  ...NOTATION_FORBIDDEN,
];
const TEST_CODES = [
  'import { registerNotationConformance } from "@miragon/modeler-api/conformance";',
  'import "diagram-js";',
];
const SHELL_CODES = ['import "@miragon/modeler-shell";'];
const TYPE_IMPORT_CODES = [
  'import { type ZodType } from "zod";\nexport type Schema = ZodType;',
  'import type { ZodType } from "zod";\nexport type Schema = ZodType;',
];
const TYPE_IMPORT_SOURCE = "packages/operations/src/type-import-probe.ts";

/** One probe per code at the path, each in a file of its own beside it. */
function probesAt(relativePath: string, codes: readonly string[]) {
  return codes.map((code, index) => ({
    file: relativePath.replace(/(\.test)?\.ts$/, `-${index}$&`),
    code,
  }));
}

const domFreeSource = (packageName: string) => `packages/${packageName}/src/boundary-probe.ts`;
const contractSource = (packageName: string) => `packages/${packageName}/src/contract-probe.ts`;
const notationSource = (packageName: string) =>
  `packages/${packageName}/src/notation/boundary-probe.ts`;
const testSource = (packageName: string) => `packages/${packageName}/test/boundary-probe.test.ts`;
const shellSource = (packageName: string) => `packages/${packageName}/src/shell-probe.ts`;

/** Every probe of a modeler, linted in one run of Oxlint. */
function modelerProbes(boundaries: ModelerBoundaries, packageNames: readonly string[]) {
  return [
    ...boundaries.domFreePackages.flatMap((packageName) => [
      ...probesAt(domFreeSource(packageName), DOM_FREE_FORBIDDEN),
      ...probesAt(contractSource(packageName), CONTRACT_CODES),
      ...probesAt(notationSource(packageName), NOTATION_CODES),
      ...probesAt(testSource(packageName), TEST_CODES),
    ]),
    ...packageNames.flatMap((packageName) => probesAt(shellSource(packageName), SHELL_CODES)),
    ...(packageNames.includes("operations") ? probesAt(TYPE_IMPORT_SOURCE, TYPE_IMPORT_CODES) : []),
  ];
}

/** The import and global restrictions each code broke at the path. */
function restrictionsOf(
  reported: ReadonlyMap<string, readonly string[]>,
  relativePath: string,
  codes: readonly string[],
) {
  return probesAt(relativePath, codes).map((probe) =>
    (reported.get(probe.file) ?? []).filter(
      (rule) => rule === "no-restricted-imports" || rule === "no-restricted-globals",
    ),
  );
}

function forbiddenRule(modelerRoot: string, ruleName: string): ForbiddenRule {
  const config = require(join(modelerRoot, ".dependency-cruiser.cjs")) as {
    forbidden: ForbiddenRule[];
  };
  const rule = config.forbidden.find((candidate) => candidate.name === ruleName);
  if (!rule) throw new Error(`${modelerRoot}: no dependency-cruiser rule "${ruleName}"`);
  return rule;
}

function ruleCovers(rule: ForbiddenRule, relativePath: string) {
  const matchesPath = new RegExp(rule.from.path ?? "").test(relativePath);
  const excluded =
    rule.from.pathNot !== undefined && new RegExp(rule.from.pathNot).test(relativePath);
  return matchesPath && !excluded;
}

describe.each(modelers)("$name boundaries", ({ root, boundaries, packageNames }) => {
  let reported: ReadonlyMap<string, readonly string[]>;
  beforeAll(() => {
    reported = OxlintProbes.rulesReported(
      relative(ROOT, root),
      modelerProbes(boundaries, packageNames),
    );
  });
  const restrictionsReported = (_: string, relativePath: string, codes: readonly string[]) =>
    restrictionsOf(reported, relativePath, codes);

  describe.each(boundaries.domFreePackages)("DOM-free package %s", (packageName) => {
    const source = domFreeSource(packageName);

    it("rejects diagram-js, DOM libraries, the shell and DOM globals in Oxlint", () => {
      restrictionsReported(root, source, DOM_FREE_FORBIDDEN).forEach((found, index) =>
        expect(found, DOM_FREE_FORBIDDEN[index]).not.toHaveLength(0),
      );
    });

    it("takes only types from the contract in Oxlint", () => {
      const [value, types] = restrictionsReported(
        root,
        contractSource(packageName),
        CONTRACT_CODES,
      );
      expect(value).not.toHaveLength(0);
      expect(types).toHaveLength(0);
    });

    it("lets its notation entry take the contract's runtime, but still no DOM library", () => {
      const notation = notationSource(packageName);
      const [runtime, ...rest] = restrictionsReported(root, notation, NOTATION_CODES);
      expect(runtime).toHaveLength(0);
      rest.forEach((found, index) => expect(found, NOTATION_FORBIDDEN[index]).not.toHaveLength(0));
      expect(ruleCovers(forbiddenRule(root, "dom-free-contract-types-only"), notation)).toBe(false);
    });

    it("lets its tests run the contract's kits, but still no DOM library", () => {
      const [kits, diagramJs] = restrictionsReported(root, testSource(packageName), TEST_CODES);
      expect(kits).toHaveLength(0);
      expect(diagramJs).not.toHaveLength(0);
    });

    it("is covered by every DOM-free dependency-cruiser rule", () => {
      for (const ruleName of [
        "dom-free-no-diagram-js",
        "dom-free-no-renderer",
        "dom-free-contract-types-only",
      ]) {
        expect(ruleCovers(forbiddenRule(root, ruleName), source), ruleName).toBe(true);
      }
    });
  });

  it("has no package that depends on the shell", () => {
    expect(packageNames.filter((packageName) => dependsOnShell(root, packageName))).toEqual([]);
  });

  it("keeps the shell out of every package", () => {
    expect(packageNames).toContain("renderer");
    for (const packageName of packageNames) {
      const source = shellSource(packageName);
      const [found] = restrictionsReported(root, source, SHELL_CODES);
      expect(found, source).not.toHaveLength(0);
      expect(ruleCovers(forbiddenRule(root, "packages-no-shell"), source), source).toBe(true);
    }
  });

  it.runIf(packageNames.includes("operations"))(
    "has its operations package import a type with `import type`, which the build erases",
    () => {
      const [inline, erased] = probesAt(TYPE_IMPORT_SOURCE, TYPE_IMPORT_CODES).map(({ file }) =>
        reported.get(file),
      );
      expect(inline).toEqual(["typescript/no-import-type-side-effects"]);
      expect(erased).toEqual([]);
    },
  );

  it("keeps the renderer outside the DOM-free rules", () => {
    const source = "packages/renderer/src/boundary-probe.ts";
    expect(ruleCovers(forbiddenRule(root, "dom-free-no-diagram-js"), source)).toBe(false);
  });
});

describe("domain-storytelling keeps egon-core out of its schema model", () => {
  const root = join(ROOT, "modelers", "domain-storytelling");
  const EGON_CORE_CODES = [
    'import "egon-core";',
    'import { createCollaborativeModeler } from "egon-core/collaborative";',
    'import type { CollaborativeExtensions } from "egon-core/collaborative";',
    'import { starterIcons } from "egon-core/icons";',
    'import "egon-core/style.css";',
  ];
  const DOCUMENT_CODES = [
    'import { checkStoryDocumentText } from "egon-core/document";',
    'import type { StoryDocumentPath } from "egon-core/document";',
  ];
  const schemaModelSource = "packages/schema-model/src/egon-core-probe.ts";
  const notationSource = "packages/schema-model/src/notation/egon-core-probe.ts";
  const rendererSource = "packages/renderer/src/egon-core-probe.ts";
  let reported: ReadonlyMap<string, readonly string[]>;
  beforeAll(() => {
    reported = OxlintProbes.rulesReported(relative(ROOT, root), [
      ...probesAt(schemaModelSource, [...EGON_CORE_CODES, ...DOCUMENT_CODES]),
      ...probesAt(notationSource, [...EGON_CORE_CODES, ...DOCUMENT_CODES]),
      ...probesAt(rendererSource, EGON_CORE_CODES.slice(0, 1)),
    ]);
  });

  /** The files an entry of egon-core resolves to, as dependency-cruiser names them from the modeler. */
  function resolvedFilesOf(entry: string): string[] {
    const manifest = JSON.parse(
      readFileSync(join(ROOT, "node_modules", "egon-core", "package.json"), "utf8"),
    ) as { exports: Record<string, string | Record<string, string>> };
    const targets = manifest.exports[entry];
    if (targets === undefined) throw new Error(`egon-core exports no "${entry}"`);
    return Object.values(typeof targets === "string" ? { default: targets } : targets).map(
      (target) => `../../node_modules/egon-core/${target.replace(/^\.\//, "")}`,
    );
  }

  function ruleRefuses(rule: ForbiddenRule, resolved: string) {
    const matchesPath = new RegExp(rule.to.path ?? "").test(resolved);
    const excluded = rule.to.pathNot !== undefined && new RegExp(rule.to.pathNot).test(resolved);
    return matchesPath && !excluded;
  }

  it("in Oxlint, so the pre-commit hook stops it, and not in the renderer", () => {
    for (const source of [schemaModelSource, notationSource]) {
      restrictionsOf(reported, source, EGON_CORE_CODES).forEach((found, index) =>
        expect(found, `${source}: ${EGON_CORE_CODES[index]}`).not.toHaveLength(0),
      );
    }
    const [renderer] = restrictionsOf(reported, rendererSource, EGON_CORE_CODES.slice(0, 1));
    expect(renderer).toHaveLength(0);
  });

  it("lets egon-core/document through in Oxlint, which needs no diagram-js and no DOM", () => {
    for (const source of [schemaModelSource, notationSource]) {
      const documentProbes = probesAt(source, [...EGON_CORE_CODES, ...DOCUMENT_CODES]).slice(
        EGON_CORE_CODES.length,
      );
      documentProbes.forEach((probe) =>
        expect(
          (reported.get(probe.file) ?? []).filter((rule) => rule === "no-restricted-imports"),
          `${source}: ${probe.code}`,
        ).toHaveLength(0),
      );
    }
  });

  it("in dependency-cruiser, which lets egon-core/document through", () => {
    const rule = forbiddenRule(root, "dom-free-no-egon-core");
    expect(ruleCovers(rule, schemaModelSource)).toBe(true);
    expect(ruleCovers(rule, notationSource)).toBe(true);
    for (const entry of [".", "./collaborative", "./icons", "./style.css"]) {
      for (const resolved of resolvedFilesOf(entry)) {
        expect(ruleRefuses(rule, resolved), resolved).toBe(true);
      }
    }
    for (const resolved of resolvedFilesOf("./document")) {
      expect(ruleRefuses(rule, resolved), resolved).toBe(false);
    }
  });
});

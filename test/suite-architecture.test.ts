import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import { ARCHITECTURE_ROOTS } from "./support/architecture-roots";
import { expectProbes, type Probe } from "./support/dependency-cruiser-probes";
import { type LintProbe, OxlintProbes } from "./support/oxlint-probes";

/**
 * The suite rules (S1 to S4), the folder rules (F1 to F4) and the encapsulation rules Oxlint
 * checks (C1, C2, C7, C8, C11) of docs/architecture/rules.md: each one rejects a probe that breaks it
 * and lets one through that keeps it. The modeler preset is probed in Event Storming, and every
 * modeler's config is checked to carry it.
 */

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(import.meta.url);
const PROBED_MODELER = "modelers/event-storming";

interface Rule {
  name: string;
  from: { path?: string | string[]; pathNot?: string | string[] };
  to: { path?: string | string[]; pathNot?: string | string[] };
}

const { layered } = require(join(ROOT, "tooling/dependency-cruiser.cjs")) as {
  layered(
    workspace: string,
    layers: readonly (string | readonly string[])[],
    options?: { entryOnly?: readonly string[] },
  ): { folders: string[]; rules: Rule[] };
};

const SUITE_RULES = [
  "layer-schema-model-innermost",
  "layer-format-below-renderer",
  "layer-renderer-below-apps",
  "layer-apps-below-e2e",
  "hosts-read-notation-not-renderer",
  "no-app-imports-app",
  "no-relative-import-across-workspaces",
  "folder-public-api",
  "no-folder-cycle",
  "test-code-only-in-tests",
];

const dependencyProbes: readonly Probe[] = [
  {
    file: "packages/schema-model/src/probe-layer.ts",
    code: 'import "@miragon/event-storming-dsl";',
    rule: "layer-schema-model-innermost",
  },
  {
    file: "packages/dsl/src/probe-layer.ts",
    code: 'import "@miragon/event-storming-renderer";',
    rule: "layer-format-below-renderer",
  },
  {
    file: "packages/renderer/src/probe-layer.ts",
    code: 'import "event-storming-ide-editor";',
    rule: "layer-renderer-below-apps",
  },
  {
    file: "apps/webapp/src/probe-layer.ts",
    code: 'import "../../../e2e/playwright.config.ts";',
    rule: "layer-apps-below-e2e",
  },
  {
    file: "apps/vscode/src/probe-host.ts",
    code: 'import "@miragon/event-storming-renderer";',
    rule: "hosts-read-notation-not-renderer",
  },
  {
    file: "apps/orca/src/probe-app.ts",
    code: 'import "event-storming-modeler/webview";',
    rule: "no-app-imports-app",
  },
  {
    file: "apps/webapp/src/probe-relative.ts",
    code: 'import "../../../packages/dsl/src/index.ts";',
    rule: "no-relative-import-across-workspaces",
  },
  {
    file: "packages/renderer/src/probe-folder/deep.ts",
    code: 'import "../draw/styles.js";',
    rule: "folder-public-api",
  },
  {
    file: "packages/renderer/src/probe-cycle-a/index.ts",
    code: 'import "../probe-cycle-b/index.js";',
    rule: "no-folder-cycle",
    from: "packages/renderer/src/probe-cycle-a",
  },
  { file: "packages/renderer/src/probe-cycle-b/index.ts", code: "export {};" },
  {
    file: "packages/renderer/src/probe-cycle-b/back.ts",
    code: 'import "../probe-cycle-a/index.js";',
  },
  {
    file: "packages/dsl/src/probe-test.ts",
    code: 'import "../test/dsl.test.ts";',
    rule: "test-code-only-in-tests",
  },
  {
    file: "apps/orca/src/probe-allowed.ts",
    code: 'import "event-storming-ide-editor";\nimport "event-storming-ide-editor/esbuild";\nimport "@miragon/event-storming-renderer";',
  },
  {
    file: "e2e/probe-allowed.ts",
    code: 'import "../../../tooling/playwright.mjs";',
  },
  {
    file: "packages/renderer/src/probe-allowed/index.ts",
    code: 'import "../draw/index.js";\nimport "@miragon/event-storming-dsl";',
  },
];

function hasTypeScript(folder: string): boolean {
  return readdirSync(folder, { withFileTypes: true }).some((entry) =>
    entry.isDirectory()
      ? hasTypeScript(join(folder, entry.name))
      : /\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts"),
  );
}

function patterns(value: string | string[] | undefined) {
  return (Array.isArray(value) ? value : value === undefined ? [] : [value]).map(
    (pattern) => new RegExp(pattern),
  );
}

/** Whether one of the rules forbids the import, without dependency-cruiser's group matching. */
function forbids(rules: readonly Rule[], from: string, to: string) {
  return rules.some(
    (rule) =>
      patterns(rule.from.path).some((pattern) => pattern.test(from)) &&
      !patterns(rule.from.pathNot).some((pattern) => pattern.test(from)) &&
      patterns(rule.to.path).some((pattern) => pattern.test(to)) &&
      !patterns(rule.to.pathNot).some((pattern) => pattern.test(to)),
  );
}

describe("the suite and folder rules of every modeler", () => {
  it("reject each import they forbid and let the public index of a folder through", () => {
    expectProbes(PROBED_MODELER, dependencyProbes);
  });

  // The board names apps/editors in modelerSuite.appLibraries: its apps reach it by name (S3), and
  // still no other app, and nothing reaches it by a relative path (S4).
  it("let an app reach an app library by name, and no other app", () => {
    expectProbes("modelers/board", [
      { file: "apps/webapp/src/probe-library.ts", code: 'import "board-suite-editors/base";' },
      {
        file: "apps/webapp/src/probe-app.ts",
        code: 'import "board-modeler/package.json";',
        rule: "no-app-imports-app",
      },
      {
        file: "apps/webapp/src/probe-relative-library.ts",
        code: 'import "../../editors/src/base.ts";',
        rule: "no-relative-import-across-workspaces",
      },
    ]);
  });

  it.each(ARCHITECTURE_ROOTS.filter((root) => root.name.startsWith("modelers/")))(
    "name every folder of a layered workspace of $name in a layer (F3)",
    ({ path }) => {
      const config = require(join(path, ".dependency-cruiser.cjs")) as {
        layers?: { workspace: string; folders: string[] }[];
      };
      for (const { workspace, folders } of config.layers ?? []) {
        const src = join(path, workspace, "src");
        const withCode = readdirSync(src, { withFileTypes: true })
          .filter((entry) => entry.isDirectory() && !entry.name.startsWith("probe-"))
          .map((entry) => entry.name)
          .filter((folder) => hasTypeScript(join(src, folder)));
        expect(
          withCode.filter((folder) => !folders.includes(folder)),
          workspace,
        ).toEqual([]);
      }
    },
  );

  it.each(ARCHITECTURE_ROOTS.filter((root) => root.name.startsWith("modelers/")))(
    "are part of $name's config",
    ({ path }) => {
      const config = require(join(path, ".dependency-cruiser.cjs")) as { forbidden: Rule[] };
      const names = config.forbidden.map((rule) => rule.name);
      expect(SUITE_RULES.filter((name) => !names.includes(name))).toEqual([]);
    },
  );
});

describe("layered (F3)", () => {
  const { folders, rules } = layered(
    "packages/renderer",
    ["model", ["draw", "theme"], "palette", "collaborative"],
    { entryOnly: ["collaborative"] },
  );
  const src = "packages/renderer/src";

  it("names every folder of its layers", () => {
    expect([...folders].sort()).toEqual(["collaborative", "draw", "model", "palette", "theme"]);
  });

  it("forbids an inner layer to import an outer one", () => {
    expect(forbids(rules, `${src}/model/types.ts`, `${src}/draw/index.ts`)).toBe(true);
    expect(forbids(rules, `${src}/draw/shape.ts`, `${src}/palette/index.ts`)).toBe(true);
    expect(forbids(rules, `${src}/palette/entries.ts`, `${src}/collaborative/index.ts`)).toBe(true);
  });

  it("lets a folder import its own layer and the inner ones", () => {
    expect(forbids(rules, `${src}/draw/shape.ts`, `${src}/theme/index.ts`)).toBe(false);
    expect(forbids(rules, `${src}/palette/entries.ts`, `${src}/model/index.ts`)).toBe(false);
    expect(forbids(rules, `${src}/collaborative/modeler.ts`, `${src}/palette/index.ts`)).toBe(
      false,
    );
  });

  it("reaches an entry-only folder from src/index.ts alone", () => {
    expect(forbids(rules, `${src}/index.ts`, `${src}/collaborative/index.ts`)).toBe(false);
    expect(forbids(rules, `${src}/Modeler.ts`, `${src}/collaborative/index.ts`)).toBe(true);
  });
});

/** A probe of the encapsulation rules: the rule it breaks, or none when every rule lets it through. */
interface EncapsulationProbe extends LintProbe {
  readonly title: string;
  readonly rule?: string;
}

const RENDERER_SOURCE = "packages/renderer/src/encapsulation-probe";

const encapsulationProbes: readonly EncapsulationProbe[] = [
  ["no-module-state", "let count = 0;\nexport const next = () => ++count;"],
  [
    "no-module-state",
    "const seen = new Set<string>();\nexport const see = (id: string) => seen.add(id);",
  ],
  ["no-open-field", "export class Counter {\n  count = 0;\n}"],
  ["no-open-field", "export class List {\n  readonly items: string[] = [];\n}"],
  ["no-open-field", "export class Named {\n  constructor(public name: string) {}\n}"],
  ["no-open-export", "export const TABLE = { a: 1 };"],
  ["no-open-export", "export const LIST = [1, 2];"],
  ["no-export-all", 'export * from "./draw/index.js";'],
].map(([rule, code], index) => ({
  title: `${rule} rejects ${JSON.stringify(code)}`,
  file: `${RENDERER_SOURCE}-${index}.ts`,
  code: code!,
  rule: `encapsulation/${rule}`,
}));

const utilityProbes: readonly EncapsulationProbe[] = [
  "packages/renderer/src/string-utils.ts",
  "packages/renderer/src/helpers/shapes.ts",
  "packages/renderer/src/util.ts",
].map((file) => ({
  title: `no-utility-module rejects ${file}`,
  file,
  code: "export {};",
  rule: "encapsulation/no-utility-module",
}));

const closedProbe: EncapsulationProbe = {
  title: "lets closed state, constant tables and DI metadata through",
  file: `${RENDERER_SOURCE}-closed.ts`,
  code: [
    'const KINDS: ReadonlySet<string> = new Set(["event"]);',
    "export const LIMIT = 3;",
    "export const TABLE = { a: 1 } as const;",
    "export const FROZEN = Object.freeze([1]);",
    "export const NAMES: readonly string[] = [];",
    "export const module = { __init__: [] };",
    "export class Closed {",
    "  static $inject = ['eventBus'];",
    "  #count = 0;",
    "  readonly items: readonly string[] = [];",
    "  constructor(private readonly name: string) {}",
    "  get count() { return this.#count + KINDS.size + this.name.length; }",
    "}",
  ].join("\n"),
};

const ownerRejected: readonly EncapsulationProbe[] = [
  [
    "a module-private function",
    `${RENDERER_SOURCE}-private.ts`,
    "function helper() {}\nexport class A {\n  run() {\n    helper();\n  }\n}",
  ],
  [
    "an arrow function",
    `${RENDERER_SOURCE}-arrow.ts`,
    "const helper = () => 1;\nexport const value = helper();",
  ],
  [
    "a function expression",
    `${RENDERER_SOURCE}-expression.ts`,
    "export const helper = function () {\n  return 1;\n};",
  ],
  [
    "an export of a file no entry re-exports",
    `${RENDERER_SOURCE}-export.ts`,
    "export function helper() {}",
  ],
  [
    "a default export of a file no entry re-exports",
    `${RENDERER_SOURCE}-default.ts`,
    "export default function () {}",
  ],
  [
    "a lowercase function beside components",
    "packages/renderer/src/ProbeLabel.tsx",
    "export function label() {}",
  ],
].map(([what, file, code]) => ({
  title: `function-has-owner rejects ${what}`,
  file: file!,
  code: code!,
  rule: "encapsulation/function-has-owner",
}));

const ownerAllowed: readonly EncapsulationProbe[] = [
  {
    title: "function-has-owner lets methods, static methods and nested functions through",
    file: `${RENDERER_SOURCE}-methods.ts`,
    code: "export class A {\n  static of() {\n    const inner = () => new A();\n    return inner();\n  }\n  #run() {}\n}",
  },
  // An entry's own file, as it stands: what an entry re-exports may stand free.
  {
    title: "function-has-owner lets a function an entry re-exports through",
    file: "packages/dsl/src/parser.ts",
  },
  {
    title: "function-has-owner lets a function of a known app entry through",
    file: "apps/vscode/src/extension.ts",
  },
  {
    title: "function-has-owner lets a React component through",
    file: "packages/renderer/src/ProbeCard.tsx",
    code: "export function StickyCard() {\n  return null;\n}",
  },
  {
    title: "function-has-owner lets a hook through",
    file: `${RENDERER_SOURCE}-hook.ts`,
    code: "export function useBoard() {}",
  },
  {
    title: "function-has-owner lets a test's helper through",
    file: "packages/renderer/src/probe.test.ts",
    code: "function fixture() {}\nfixture();",
  },
  {
    title: "function-has-owner lets test support through",
    file: "packages/renderer/test/support/probe.ts",
    code: "export function fixture() {}",
  },
  {
    title: "leaves a module mock's surface alone: it is the foreign module's",
    file: "apps/vscode/test/__mocks__/probe-module.ts",
    code: 'let tabs = 0;\nexport const window = { tabs };\nexport class Diagnostic {\n  source = "";\n}',
  },
  {
    title: "leaves a test file's module-level fixtures alone",
    file: "packages/renderer/test/probe.test.ts",
    code: "let modeler: unknown;\nexport const get = () => modeler;",
  },
];

/** A class of 501 code lines: one over the limit of a source file. */
const LONG_CLASS = [
  "export class Long {",
  "  readonly #value = 1;",
  ...Array.from({ length: 166 }, (_, index) => [
    `  value${index}(): number {`,
    "    return this.#value;",
    "  }",
  ]).flat(),
  "}",
  "",
].join("\n");

const ALL_ENCAPSULATION_PROBES = [
  ...encapsulationProbes,
  ...utilityProbes,
  closedProbe,
  ...ownerRejected,
  ...ownerAllowed,
];

describe("the encapsulation rules in Oxlint", () => {
  let reported: ReadonlyMap<string, readonly string[]>;
  beforeAll(() => {
    reported = OxlintProbes.rulesReported(PROBED_MODELER, ALL_ENCAPSULATION_PROBES);
  });
  const encapsulationRules = (file: string) =>
    (reported.get(file) ?? []).filter((rule) => rule.startsWith("encapsulation/"));

  it.each(ALL_ENCAPSULATION_PROBES.filter((probe) => probe.rule))("$title", ({ file, rule }) => {
    expect(encapsulationRules(file)).toContain(rule);
  });

  it.each(ALL_ENCAPSULATION_PROBES.filter((probe) => !probe.rule))("$title", ({ file }) => {
    expect(encapsulationRules(file)).toEqual([]);
  });

  it.each(ARCHITECTURE_ROOTS)(
    "function-has-owner, no-static-only-class and max-params are on in the sources of $name",
    ({ name }) => {
      const file = name.startsWith("modelers/")
        ? "packages/renderer/src/owner-probe.ts"
        : "src/owner-probe.ts";
      const code = [
        "export function free() {}",
        "export class Bag {",
        "  static one(): number {",
        "    return 1;",
        "  }",
        "}",
        "export class PrivateBag {",
        "  static #one = 1;",
        "  static one(): number {",
        "    return PrivateBag.#one;",
        "  }",
        "}",
        "export class BlockBag {",
        "  static {",
        "    void BlockBag.name;",
        "  }",
        "}",
        "export class SealedBag {",
        "  private constructor() {}",
        "  static one(): number {",
        "    return 1;",
        "  }",
        "}",
        "export class Wide {",
        "  readonly #base = 1;",
        "  sum(a: number, b: number, c: number, d: number, e: number): number {",
        "    return this.#base + a + b + c + d + e;",
        "  }",
        "}",
      ].join("\n");
      const long = file.replace("owner-probe.ts", "size-probe.ts");
      const reported = OxlintProbes.rulesReported(name, [
        { file, code },
        { file: long, code: LONG_CLASS },
      ]);
      const rules = reported.get(file);
      expect(rules).toContain("encapsulation/function-has-owner");
      const staticOnly = rules?.filter((rule) => rule === "encapsulation/no-static-only-class");
      expect(staticOnly).toHaveLength(4);
      expect(rules).toContain("max-params");
      expect(reported.get(long)).toContain("max-lines");
    },
  );

  it("lets a class with state, four parameters and a test's static helpers and size through", () => {
    const source = `${RENDERER_SOURCE}-shapes.ts`;
    const test = "packages/renderer/src/shapes-probe.test.ts";
    const longTest = "packages/renderer/src/size-probe.test.ts";
    const rules = OxlintProbes.rulesReported(PROBED_MODELER, [
      { file: longTest, code: `${LONG_CLASS}new Long();\n` },
      {
        file: source,
        code: "export class Narrow {\n  readonly #base = 1;\n  static of(): Narrow {\n    return new Narrow();\n  }\n  sum(a: number, b: number, c: number, d: number): number {\n    return this.#base + a + b + c + d;\n  }\n}\nexport class Refusal extends Error {\n  static of(): Refusal {\n    return new Refusal();\n  }\n}\nexport class Marker {}\n",
      },
      {
        file: test,
        code: "class Fixture {\n  static of(a: number, b: number, c: number, d: number, e: number): number {\n    return a + b + c + d + e;\n  }\n}\nFixture.of(1, 2, 3, 4, 5);\n",
      },
    ]);
    for (const file of [source, test]) {
      expect(rules.get(file), file).not.toContain("encapsulation/no-static-only-class");
      expect(rules.get(file), file).not.toContain("max-params");
    }
    expect(rules.get(longTest)).not.toContain("max-lines");
  });
});

describe("the type-aware rules in Oxlint", () => {
  it("rejects a promise nobody awaits, and lets a voided one through", () => {
    const floating = "packages/renderer/src/promise-probe.ts";
    const voided = "packages/renderer/src/promise-probe-voided.ts";
    const code = (call: string) =>
      `export class Later {\n  async value(): Promise<number> {\n    return 1;\n  }\n  run(): void {\n    ${call};\n  }\n}\n`;
    const rules = OxlintProbes.rulesReported(
      PROBED_MODELER,
      [
        { file: floating, code: code("this.value()") },
        { file: voided, code: code("void this.value()") },
      ],
      { typeAware: true },
    );
    expect(rules.get(floating)).toContain("typescript/no-floating-promises");
    expect(rules.get(voided)).not.toContain("typescript/no-floating-promises");
  });
});

describe("the lint directives of the suite", () => {
  it("say why they turn a rule off (`-- <why>`)", () => {
    const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], {
      cwd: ROOT,
      encoding: "utf8",
    })
      .split("\n")
      .filter((file) => /\.(ts|tsx|js|mjs|cjs)$/.test(file) && existsSync(join(ROOT, file)));
    const directive = /\/[/*]\s*(eslint|oxlint)-disable(-next-line|-line)?\b(?![^\n]*\s--\s)/;
    const bare = files.flatMap((file) =>
      readFileSync(join(ROOT, file), "utf8")
        .split("\n")
        .flatMap((line, index) => (directive.test(line) ? [`${file}:${index + 1}`] : [])),
    );
    expect(bare).toEqual([]);
  });
});

describe("the import extensions in Oxlint", () => {
  it("asks a package that tsc declares for the .js of a relative import, and no other", () => {
    const declared = "packages/dsl/src/extension-probe.ts";
    const bundled = "packages/renderer/src/extension-probe.ts";
    const code = 'import { Lexer } from "./lexer";\nexport const lexer = Lexer;\n';
    const rules = OxlintProbes.rulesReported(PROBED_MODELER, [
      { file: declared, code },
      { file: bundled, code: 'import { styles } from "./draw";\nexport const all = styles;\n' },
    ]);
    expect(rules.get(declared)).toContain("import/extensions");
    expect(rules.get(bundled)).not.toContain("import/extensions");
  });
});

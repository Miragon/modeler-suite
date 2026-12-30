import { existsSync, readdirSync } from "node:fs";
import { join, relative } from "node:path";
import { readModelerBoundaries } from "./modeler-boundaries.cjs";
import { entryNamesOf } from "./workspace-entries.mjs";

const JS_PLUGINS = [
  join(import.meta.dirname, "oxlint-plugin-encapsulation.mjs"),
  join(import.meta.dirname, "oxlint-plugin-doc-comment.mjs"),
];

const SHELL_MESSAGE = "Only the apps mount the shell; no package under packages/ imports it.";
const CONTRACT_MESSAGE = "DOM-free packages take only types from the contract.";
const DIAGRAM_JS_MESSAGE = "DOM-free packages must not import diagram-js (P1).";

const SHELL_RESTRICTED_IMPORTS = {
  paths: [{ name: "@miragon/modeler-shell", message: SHELL_MESSAGE }],
  patterns: [{ group: ["@miragon/modeler-shell/**"], message: SHELL_MESSAGE }],
};

// A pattern's `*` stops at a `/` in Oxlint, so a subpath needs `**`.
const DOM_RESTRICTED_IMPORTS = {
  paths: [
    { name: "diagram-js", message: DIAGRAM_JS_MESSAGE },
    { name: "tiny-svg", message: "DOM-free packages must not import tiny-svg (P1)." },
    { name: "min-dom", message: "DOM-free packages must not import min-dom (P1)." },
    ...SHELL_RESTRICTED_IMPORTS.paths,
    { name: "@miragon/modeler-api", allowTypeImports: true, message: CONTRACT_MESSAGE },
  ],
  patterns: [
    { group: ["diagram-js/**"], message: DIAGRAM_JS_MESSAGE },
    ...SHELL_RESTRICTED_IMPORTS.patterns,
    { group: ["@miragon/modeler-api/**"], allowTypeImports: true, message: CONTRACT_MESSAGE },
  ],
};

/** A notation entry builds the descriptor on the contract's runtime: its merge, ModelOutline. */
const NOTATION_ENTRY_RESTRICTED_IMPORTS = {
  paths: DOM_RESTRICTED_IMPORTS.paths.filter((path) => path.name !== "@miragon/modeler-api"),
  patterns: DOM_RESTRICTED_IMPORTS.patterns,
};

const DOM_FREE_TEST_RESTRICTED_IMPORTS = {
  paths: NOTATION_ENTRY_RESTRICTED_IMPORTS.paths,
  patterns: DOM_RESTRICTED_IMPORTS.patterns.filter(
    (pattern) => !pattern.group.includes("@miragon/modeler-api/**"),
  ),
};

const IGNORED_FILES = [
  "**/dist/**",
  "**/node_modules/**",
  "**/coverage/**",
  "**/test-results/**",
  // What a local build of the Orca plugin and the Confluence harness leaves: bundles, not sources.
  "apps/orca/plugin/**",
  "**/harness-build/**",
  "oxlint.config.ts",
  "**/*.config.{js,ts,mjs,cjs}",
  ".dependency-cruiser.cjs",
];

/** What ESLint's and typescript-eslint's recommended sets add to Oxlint's category correctness. */
const RECOMMENDED_RULES = {
  "no-array-constructor": "error",
  "no-case-declarations": "error",
  "no-empty": "error",
  "no-fallthrough": "error",
  "no-prototype-builtins": "error",
  "no-regex-spaces": "error",
  "no-useless-assignment": "error",
  "no-var": "error",
  "prefer-rest-params": "error",
  "prefer-spread": "error",
  "preserve-caught-error": "error",
  "prefer-const": ["error", { ignoreReadBeforeAssign: true }],
  "no-unused-vars": ["error", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
  "typescript/ban-ts-comment": "error",
  "typescript/no-empty-object-type": "error",
  "typescript/no-explicit-any": "error",
  "typescript/no-namespace": "error",
  "typescript/no-require-imports": "error",
  "typescript/no-unnecessary-type-constraint": "error",
  "typescript/no-unsafe-function-type": "error",
  "typescript/consistent-type-imports": [
    "error",
    { prefer: "type-imports", fixStyle: "inline-type-imports" },
  ],
  "doc-comment/layout": "error",
  // Its findings copy a collection before a loop that may change it: the copy is the point.
  "unicorn/no-useless-spread": "off",
};

const TYPE_AWARE_RULES = {
  "typescript/no-floating-promises": "error",
  "typescript/no-misused-promises": "error",
  "typescript/await-thenable": "error",
  // The type-aware rules of the category correctness whose findings, at the switch, were idioms:
  // diagram-js modules and Vitest's mocks hand methods on by design (937 findings),
  "typescript/unbound-method": "off",
  // `() => void count++` returns nothing on purpose (33),
  "typescript/no-meaningless-void-operator": "off",
  // hex digits spread into characters and the Confluence harness's ports, own fields only (19),
  "typescript/no-misused-spread": "off",
  // `String(reader.result)` after readAsDataURL, which is a string (16),
  "typescript/no-base-to-string": "off",
  // lists of strings, and of string tuples, sorted by code unit on purpose (16),
  "typescript/require-array-sort-compare": "off",
  // numbers and lists in messages of tests and test drivers (9),
  "typescript/restrict-template-expressions": "off",
  // `new Function` that rebuilds a function in a test page or a bundle in a test (5).
  "typescript/no-implied-eval": "off",
  // an optional parameter spelled `x?: T | undefined`, the board's convention (8).
  "typescript/no-duplicate-type-constituents": "off",
  // Before a build, a sibling package's types from its `dist` are unresolved and read as errors:
  // it flagged every union with one of them, while lint runs before the build in the hook and CI.
  "typescript/no-redundant-type-constituents": "off",
};

const ENCAPSULATION_RULES = {
  "encapsulation/no-module-state": "error",
  "encapsulation/no-open-field": "error",
  "encapsulation/no-open-export": "error",
  "encapsulation/no-export-all": "error",
  "encapsulation/no-utility-module": "error",
};

const TEST_FILES = ["**/*.{test,spec}.{ts,tsx}"];

/** The workspaces under a root: a modeler's packages and apps, or a shared package itself. */
function workspacesOf(root) {
  const nested = ["packages", "apps"].flatMap((kind) =>
    existsSync(join(root, kind))
      ? readdirSync(join(root, kind))
          .map((name) => join(root, kind, name))
          .filter((folder) => existsSync(join(folder, "package.json")))
      : [],
  );
  return nested.length > 0 ? nested : [root];
}

/**
 * C1, C2, C7 and C8 of docs/architecture/rules.md for sources and test support alike; a test file
 * itself may keep its fixtures in module-level variables. C11 holds for sources alone.
 */
function encapsulationOverrides(root) {
  return [
    {
      files: ["**/*.{ts,tsx}"],
      excludeFiles: [...TEST_FILES, "**/*.d.ts"],
      rules: ENCAPSULATION_RULES,
    },
    {
      // A module mock stands in for a foreign module: its state lives on module level and its
      // surface is the foreign module's, open fields and mutable exports included.
      files: ["**/__mocks__/**"],
      rules: {
        "encapsulation/no-module-state": "off",
        "encapsulation/no-open-field": "off",
        "encapsulation/no-open-export": "off",
      },
    },
    {
      files: ["**/src/**/*.{ts,tsx}"],
      excludeFiles: [...TEST_FILES, "**/*.d.ts", "**/__mocks__/**"],
      rules: {
        "encapsulation/function-has-owner": [
          "error",
          { entries: entryNamesOf(workspacesOf(root)) },
        ],
      },
    },
  ];
}

const linesAtMost = (max) => ["error", { max, skipBlankLines: true, skipComments: true }];

/** The limits of a root's sources (docs/architecture/rules.md, Sizes) and C11's second half. */
function sourceLimits(files) {
  return {
    files,
    excludeFiles: TEST_FILES,
    rules: {
      complexity: ["error", 25],
      "max-depth": ["error", 6],
      "max-lines-per-function": linesAtMost(100),
      "max-lines": linesAtMost(500),
      "max-params": ["error", 4],
      "encapsulation/no-static-only-class": "error",
    },
  };
}

/** A file over a limit when it came keeps a ceiling of its own, at its size: lower it, never raise it. */
export function grandfatheredCeilings(file, { complexity, functionLines, fileLines, params }) {
  return {
    files: [file],
    rules: {
      ...(complexity && { complexity: ["error", complexity] }),
      ...(functionLines && { "max-lines-per-function": linesAtMost(functionLines) }),
      ...(fileLines && { "max-lines": linesAtMost(fileLines) }),
      ...(params && { "max-params": ["error", params] }),
    },
  };
}

/**
 * A package whose declarations `tsc` writes (`tsconfig.build.json`) names the `.js` of every
 * relative import: a consumer on moduleResolution nodenext resolves its `.d.ts` files only so.
 */
function declaredImportExtensions(packageFolders) {
  return {
    files: packageFolders
      .filter((folder) => existsSync(join(folder.path, "tsconfig.build.json")))
      .map((folder) => `${folder.glob}src/**/*.{ts,tsx}`),
    rules: {
      "import/extensions": ["error", "always", { ignorePackages: true, checkTypeImports: true }],
    },
  };
}

function baseConfig(plugins) {
  return {
    plugins: ["eslint", "typescript", "unicorn", "oxc", "import", ...plugins],
    jsPlugins: JS_PLUGINS,
    categories: { correctness: "error" },
    env: { es2022: true },
    ignorePatterns: IGNORED_FILES,
    rules: { ...RECOMMENDED_RULES, ...TYPE_AWARE_RULES },
  };
}

/** A modeler's own restrictions of its DOM-free packages, after the suite's. */
function withOwnRestrictions(restrictions, own) {
  return {
    paths: [...restrictions.paths, ...(own.paths ?? [])],
    patterns: [...restrictions.patterns, ...(own.patterns ?? [])],
  };
}

/**
 * The Oxlint config of a modeler: the suite's rules, P1 for the DOM-free packages its package.json
 * names (`modelerSuite.domFreePackages`), the shell boundary and the encapsulation rules. Its own
 * `plugins` (such as `react`) and `overrides` (such as ceilings) come in through `options`, and so
 * do the imports its DOM-free packages refuse beyond P1 (`domFreeRestrictedImports`, `paths` and
 * `patterns` as `no-restricted-imports` takes them): Oxlint replaces that rule's list per override,
 * so an override of the modeler's own would lose it to the preset's DOM-free overrides.
 */
export function modelerOxlintConfig(
  modelerRoot,
  { plugins = [], overrides = [], domFreeRestrictedImports = {} } = {},
) {
  const { domFreePackages } = readModelerBoundaries(modelerRoot);
  const ofDomFreePackages = (pattern) =>
    domFreePackages.map((packageName) => `packages/${packageName}/${pattern}`);
  const restricted = (restrictions) => [
    "error",
    withOwnRestrictions(restrictions, domFreeRestrictedImports),
  ];
  return {
    ...baseConfig(plugins),
    overrides: [
      sourceLimits(["packages/*/src/**/*.{ts,tsx}", "apps/*/src/**/*.{ts,tsx}"]),
      declaredImportExtensions(
        workspacesOf(modelerRoot)
          .filter((path) => relative(modelerRoot, path).startsWith("packages"))
          .map((path) => ({ path, glob: `${relative(modelerRoot, path)}/` })),
      ),
      {
        files: ["packages/renderer/**/*.{ts,tsx}", "apps/**/*.{ts,tsx}", "e2e/**/*.ts"],
        env: { browser: true },
      },
      { files: ["apps/vscode/**/*.{ts,tsx}"], env: { browser: true, node: true } },
      { files: ["**/*.{js,mjs,cjs}", ...TEST_FILES], env: { node: true } },
      {
        // An operations package's light entries load no schema model and no zod. `import { type X }`
        // stays in the build as an import for its side effects and loads the module after all;
        // `import type { X }` is erased.
        files: ["packages/operations/src/**/*.ts"],
        rules: { "typescript/no-import-type-side-effects": "error" },
      },
      ...overrides,
      ...encapsulationOverrides(modelerRoot),
      {
        files: ["packages/*/src/**/*.{ts,tsx}"],
        rules: { "no-restricted-imports": ["error", SHELL_RESTRICTED_IMPORTS] },
      },
      {
        files: ofDomFreePackages("**/*.{ts,tsx}"),
        env: { browser: false, node: true },
        rules: {
          "no-restricted-imports": restricted(DOM_RESTRICTED_IMPORTS),
          "no-restricted-globals": [
            "error",
            { name: "window", message: "DOM-free package: no window (P1)." },
            { name: "document", message: "DOM-free package: no document (P1)." },
          ],
        },
      },
      {
        files: ofDomFreePackages("src/notation/**/*.ts"),
        rules: { "no-restricted-imports": restricted(NOTATION_ENTRY_RESTRICTED_IMPORTS) },
      },
      {
        // Tests ship nothing: they run the contract's kits on the package, but stay DOM-free.
        files: ofDomFreePackages("test/**/*.ts"),
        rules: { "no-restricted-imports": restricted(DOM_FREE_TEST_RESTRICTED_IMPORTS) },
      },
    ],
  };
}

/** The Oxlint config of a shared package under packages/: the suite's rules and encapsulation. */
export function sharedPackageOxlintConfig(packageRoot, { overrides = [] } = {}) {
  return {
    ...baseConfig([]),
    env: { es2022: true, browser: true, node: true },
    overrides: [
      sourceLimits(["src/**/*.{ts,tsx}"]),
      declaredImportExtensions([{ path: packageRoot, glob: "" }]),
      ...overrides,
      ...encapsulationOverrides(packageRoot),
    ],
  };
}

import type { KnipConfig } from "knip";

// C9 of docs/architecture/rules.md: no file, dependency or export nobody uses. One entry per kind
// of workspace; a workspace's package.json `exports`, `bin` and scripts are its entries, and the
// plugins (Vitest, Playwright, Vite, tsup, esbuild, Oxlint) add their configs, tests and inputs.
// Left out, as no code of the suite: dist, test results, docs/ and extensions/confluence (npm
// projects of their own) and the new-modeler template (the start of a repository of its own).

/** A `.d.mts` types the `.mjs` beside it for TypeScript; knip resolves an import to the `.mjs`. */
const SCRIPT_DECLARATIONS = "**/*.d.mts";

const config = {
  workspaces: {
    ".": {
      entry: [
        "test/**/*.test.ts",
        ".github/scripts/**/*.mjs",
        "plugins/modeler-kit/skills/new-modeler/scripts/*.mjs",
        SCRIPT_DECLARATIONS,
      ],
      project: [
        "test/**/*.{ts,mts}",
        "tooling/**/*.{cjs,mjs,mts}",
        ".github/scripts/**/*.{mjs,mts}",
        "plugins/modeler-kit/skills/new-modeler/scripts/**/*.mjs",
      ],
      // the root holds the Playwright preset of the modelers' suites (tooling/), no suite of its own
      playwright: false,
      // the globs of its projects would reach the template's tests: the root's tests are these
      vitest: { config: ["test/vitest.config.mts"], entry: ["test/**/*.test.ts"] },
    },
    "packages/*": {
      // the shell's demo pages, which demo/vite.config.ts serves and the shell's e2e suite opens
      entry: ["demo/*.html"],
    },
    "modelers/*": {
      // the checkers the Claude skills of a modeler's plugin run, by path
      entry: ["plugins/*/skills/*/scripts/*.mjs"],
    },
    "modelers/*/packages/*": {},
    "modelers/c4/packages/dsl": {
      // the Structurizr snapshots, a script run by hand that compiles and runs Structurizr's Java
      // parser with Maven
      entry: ["scripts/structurizr-snapshots/snapshot.mjs", SCRIPT_DECLARATIONS],
      ignoreBinaries: ["java", "javac", "mvn"],
    },
    "modelers/c4/packages/renderer": {
      // a ranged peer the renderer's README asks a host to share with diagram-js, and every ranged
      // peer keeps its exact devDependency (root AGENTS.md, Dependencies)
      ignoreDependencies: ["tiny-svg"],
    },
    "modelers/domain-storytelling/packages/schema-model": {
      // the icons' SVG files, which icon-catalogue.sync.test.ts and both apps' notices scripts read
      // by path through the package's package.json
      ignoreDependencies: ["@material-design-icons/svg"],
    },
    "modelers/team-topologies/packages/operations": {
      // the modeler's release component: release-please releases a package with what it depends on,
      // so this one gets a new schema model with every release (docs/ci-and-releases.md, Releases)
      ignoreDependencies: ["@miragon/team-topologies-modeler-workspace"],
    },
    "modelers/*/apps/*": {
      entry: [
        // the extension's host bundle, which package.json names as dist/extension.cjs
        "src/extension.ts",
        // the Confluence app's local harness, which its build.mjs bundles by path
        "src/harness.ts",
        SCRIPT_DECLARATIONS,
        // the web app's Vite config, read for its imports: run, it needs the notation from the
        // packages' dist, which CI's shared job does not build
        "vite.config.ts",
      ],
      vite: { config: [] },
    },
    "modelers/*/e2e": {
      // the test pages the webview's Vite server (webview/vite.config.ts) serves
      entry: ["webview/*.html"],
    },
    "extensions/modeler-collection": {},
  },
} satisfies KnipConfig;

export default config;

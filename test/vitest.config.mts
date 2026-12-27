import { defineConfig } from "vitest/config";

// The repository's own checks: the modeler-kit plugin, the release config, every modeler's
// boundaries, Dependabot's auto-merge workflow, the PR title check, the root overrides, the
// brand-lint config, CI's path decisions and the listings against the Netlify sites, packages and
// extensions. The template under plugins/ carries test files of its
// own, which run in the repository the template starts, never here.

// The lint and cruise probes write files into the modelers, which the scans of the other files
// read, and their scans read each other's probes: the probes run one file at a time, after the scans.
const PROBES = [
  "test/suite-architecture.test.ts",
  "test/modeler-boundaries.test.ts",
  "test/shell-boundaries.test.ts",
  "test/api-boundaries.test.ts",
  "test/diagram-js-boundaries.test.ts",
  "test/confluence-boundaries.test.ts",
];

export default defineConfig({
  test: {
    testTimeout: 60_000,
    projects: [
      {
        extends: true,
        test: { name: "checks", include: ["test/**/*.test.ts"], exclude: PROBES },
      },
      {
        extends: true,
        test: {
          name: "probes",
          include: PROBES,
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
    ],
  },
});

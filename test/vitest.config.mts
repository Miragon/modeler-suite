import { defineConfig } from "vitest/config";

// The repository's own checks: the modeler-kit plugin, the release config, every modeler's
// boundaries, Dependabot's auto-merge workflow, the PR title check, the root overrides, the
// brand-lint config, CI's path decisions and the listings against the Netlify sites, packages and
// extensions. The template under plugins/ carries test files of its
// own, which run in the repository the template starts, never here.
export default defineConfig({
  test: {
    include: ["test/**/*.test.ts"],
    testTimeout: 60_000,
  },
});

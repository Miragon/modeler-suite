import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "source",
          environment: "node",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "test/built/**"],
          // designIQ ran these with --test-timeout=300000: the engine checks near the size cap and
          // the timed geometry walks take up to three runs each, and a child process has 20 s
          testTimeout: 300_000,
        },
      },
      {
        // the built entries as a consumer loads them (npm run build first): Node's own loader on
        // dist/, with path-intersection from node_modules
        test: {
          name: "dist",
          environment: "node",
          include: ["test/built/**/*.test.ts"],
          testTimeout: 300_000,
        },
      },
    ],
  },
});

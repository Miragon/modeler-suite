import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Apart from the unit and browser projects: it needs a display, downloads VS Code, and two runs
// at once would write into the same VS Code cache.
export default defineConfig({
  resolve: {
    alias: {
      "@miragon/domain-storytelling-schema-model/notation": fileURLToPath(
        new URL("../../../packages/schema-model/src/notation/index.ts", import.meta.url),
      ),
      "@miragon/domain-storytelling-schema-model": fileURLToPath(
        new URL("../../../packages/schema-model/src/index.ts", import.meta.url),
      ),
    },
  },
  test: {
    name: "vscode",
    root: fileURLToPath(new URL(".", import.meta.url)),
    include: ["**/*.test.ts"],
    environment: "node",
    fileParallelism: false,
  },
});

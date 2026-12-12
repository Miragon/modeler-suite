import { defineConfig } from "vitest/config";

export default defineConfig({
  test: { name: "confluence", environment: "node", include: ["test/**/*.test.ts"] },
});

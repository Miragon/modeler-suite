import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", "notation/index": "src/notation/index.ts" },
  format: ["esm", "cjs"],
  sourcemap: true,
  clean: true,
  external: ["@miragon/c4-schema-model", "@miragon/modeler-api"],
});

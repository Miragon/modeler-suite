import { defineConfig } from "tsup";

export default defineConfig({
  entry: { index: "src/index.ts", "notation/index": "src/notation/index.ts" },
  format: ["esm", "cjs"],
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: "es2022",
  external: ["@miragon/event-storming-schema-model", "@miragon/modeler-api"],
});

import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    interactions: "src/interactions.ts",
    "notation/index": "src/notation/index.ts",
  },
  format: ["esm", "cjs"],
  clean: true,
  sourcemap: true,
  treeshake: true,
  target: "es2022",
  external: ["@miragon/modeler-api"],
});

import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/findings.ts", "src/reading.ts"],
  // ESM only, as the kit it stands on (@miragon/modeler-operations) is
  format: ["esm"],
  sourcemap: true,
  clean: true,
  treeshake: true,
  target: "es2022",
});

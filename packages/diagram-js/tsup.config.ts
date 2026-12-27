import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/shortcuts.ts"],
  format: ["esm"],
  sourcemap: true,
  clean: true,
  external: [/^diagram-js(\/|$)/, /^didi$/, "@miragon/modeler-api"],
});

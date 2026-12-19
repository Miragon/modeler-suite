import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts", "src/conformance.ts"],
  // ESM only: path-intersection, which the routes of src/kit/manhattan.ts call, is ESM only, and a
  // CommonJS build would require it
  format: ["esm"],
  dts: true,
  sourcemap: true,
  clean: true,
  // ./conformance imports node:assert/strict; without the prefix a bundler may take the npm polyfill
  removeNodeProtocol: false,
});

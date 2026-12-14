import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const fromModeler = (path: string): string =>
  fileURLToPath(new URL(`../../../../${path}`, import.meta.url));

/** The IDE editor's esbuild build inlines `?dataurl` imports; Vite's `?inline` does the same. */
const dataUrlImports: Plugin = {
  name: "dataurl-imports",
  enforce: "pre",
  async resolveId(source, importer) {
    if (!source.endsWith("?dataurl")) return null;
    const resolved = await this.resolve(source.slice(0, -"?dataurl".length), importer, {
      skipSelf: true,
    });
    return resolved ? `${resolved.id}?inline` : null;
  },
};

/**
 * The custom block: Notion's dev shell serves it with this config, and `ntn workers deploy` builds
 * it into dist/. The @miragon/event-storming-* packages come from source, as in the other apps.
 */
export default defineConfig({
  base: "./",
  plugins: [dataUrlImports],
  resolve: {
    alias: [
      {
        find: "@miragon/event-storming-renderer/assets/event-storming.css",
        replacement: fromModeler("packages/renderer/src/assets/event-storming.css"),
      },
      {
        find: "@miragon/event-storming-renderer",
        replacement: fromModeler("packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/event-storming-schema-model",
        replacement: fromModeler("packages/schema-model/src/index.ts"),
      },
      {
        find: "@miragon/event-storming-dsl",
        replacement: fromModeler("packages/dsl/src/index.ts"),
      },
      {
        find: "@miragon/event-storming-transforms",
        replacement: fromModeler("packages/transforms/src/index.ts"),
      },
    ],
  },
  build: { target: "es2022", outDir: "dist", emptyOutDir: true },
  server: {
    // the suite hoists node_modules (fonts, the shell's styles) to its root, outside this modeler
    fs: {
      allow: [fromModeler(""), fromModeler("../../node_modules"), fromModeler("../../packages")],
    },
  },
});

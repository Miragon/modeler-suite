import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const fromRepository = (path: string): string =>
  fileURLToPath(new URL(`../../${path}`, import.meta.url));

/** The extension's esbuild build inlines `?dataurl` imports; Vite's `?inline` does the same. */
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
 * The VS Code webview test page: apps/vscode/src/webview/main.ts inside the shell's VS Code stub.
 * Like apps/webapp/vite.config.ts it resolves @miragon/event-storming-* to the package sources, so
 * the suite runs without a prior build.
 */
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  plugins: [dataUrlImports],
  resolve: {
    alias: [
      {
        find: "@miragon/event-storming-renderer/assets/event-storming.css",
        replacement: fromRepository("packages/renderer/src/assets/event-storming.css"),
      },
      {
        find: "@miragon/event-storming-renderer",
        replacement: fromRepository("packages/renderer/src/index.ts"),
      },
      {
        find: "@miragon/event-storming-schema-model",
        replacement: fromRepository("packages/schema-model/src/index.ts"),
      },
      {
        find: "@miragon/event-storming-dsl/notation",
        replacement: fromRepository("packages/dsl/src/notation/index.ts"),
      },
      {
        find: "@miragon/event-storming-dsl",
        replacement: fromRepository("packages/dsl/src/index.ts"),
      },
    ],
  },
  server: {
    host: "127.0.0.1",
    port: Number(process.env.E2E_WEBVIEW_PORT ?? 5190),
    strictPort: true,
    // the suite hoists node_modules (fonts, the shell's styles) to its root, outside this modeler
    fs: {
      allow: [
        fromRepository(""),
        fileURLToPath(new URL("../../../../node_modules", import.meta.url)),
      ],
    },
  },
});

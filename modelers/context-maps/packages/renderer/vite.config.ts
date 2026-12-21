import { resolve } from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

// diagram-js & its dependency tree are externalized, so they aren't duplicated in the
// consumer bundle (the host app/extension bundles them once from its own node_modules).
const EXTERNAL = [
  "diagram-js",
  /^diagram-js\//,
  "diagram-js-direct-editing",
  /^diagram-js-direct-editing\//,
  "tiny-svg",
  "min-dom",
  "min-dash",
  "didi",
  "object-refs",
  "inherits-browser",
  "path-intersection",
  "@miragon/context-maps-schema-model",
  /^@miragon\/context-maps-schema-model\//,
  "@miragon/modeler-api",
  /^@miragon\/modeler-api\//,
  "@miragon/modeler-diagram-js",
  /^@miragon\/modeler-diagram-js\//,
];

export default defineConfig({
  build: {
    target: "es2022",
    sourcemap: true,
    cssCodeSplit: false,
    lib: {
      // ./shortcuts: the map's shortcut groups alone, which a Node test loads without diagram-js or
      // the stylesheet.
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        shortcuts: resolve(__dirname, "src/chrome/shortcuts.ts"),
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
      cssFileName: "context-maps",
    },
    rollupOptions: {
      external: EXTERNAL,
    },
  },
  plugins: [
    dts({
      entryRoot: "src",
      include: ["src/**/*.ts"],
      exclude: ["src/**/*.test.ts"],
    }),
  ],
});

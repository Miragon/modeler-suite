import { resolve } from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

// diagram-js & its dependency tree are externalized (peer/external),
// so they don't end up duplicated in the consumer bundle (concept doc §10.3).
const EXTERNAL = [
  "diagram-js",
  /^diagram-js\//,
  "tiny-svg",
  "min-dom",
  "min-dash",
  "didi",
  "object-refs",
  "inherits-browser",
  "path-intersection",
  "@miragon/wardley-schema-model",
  "@miragon/wardley-dsl",
  /^@miragon\/wardley-dsl\//,
  "@miragon/modeler-api",
  "@miragon/modeler-diagram-js",
  /^@miragon\/modeler-diagram-js\//,
];

export default defineConfig({
  build: {
    target: "es2022",
    sourcemap: true,
    cssCodeSplit: false,
    lib: {
      // `./themes` is DOM-free, for hosts that read the list outside the browser (a VS Code
      // extension host); so is `./shortcuts`, the map's shortcut table, which a Node test loads
      // without diagram-js or the stylesheet.
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        "appearance/index": resolve(__dirname, "src/appearance/index.ts"),
        "map-menu/shortcuts": resolve(__dirname, "src/map-menu/shortcuts.ts"),
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
      cssFileName: "wardley",
    },
    rollupOptions: {
      external: EXTERNAL,
      // The Lucide and Feather notices of the inlined icon geometry ship with the bundle.
      output: { comments: { legal: true } },
    },
  },
  plugins: [
    dts({
      entryRoot: "src",
      include: ["src/**/*.ts"],
      rollupTypes: true,
    }),
  ],
});

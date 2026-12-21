import { resolve } from "node:path";
import { defineConfig } from "vite";
import dts from "vite-plugin-dts";

// diagram-js & its dependency tree are externalized (peer/external),
// so they don't end up duplicated in the consumer bundle.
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
  "@miragon/event-storming-schema-model",
  "@miragon/event-storming-dsl",
  /^@miragon\/event-storming-dsl\//,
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
      // ./board-menu: the board's menu and shortcut tables alone, which a Node test loads without
      // diagram-js or the stylesheet.
      entry: {
        index: resolve(__dirname, "src/index.ts"),
        "board-menu": resolve(__dirname, "src/board-menu/index.ts"),
      },
      formats: ["es"],
      fileName: (_format, entryName) => `${entryName}.js`,
      cssFileName: "event-storming",
    },
    rollupOptions: {
      external: EXTERNAL,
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

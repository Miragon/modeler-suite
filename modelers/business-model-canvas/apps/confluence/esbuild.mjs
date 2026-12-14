// The canvas's esbuild options for Confluence: the editor bundle is the IDE editor's, as the VS
// Code webview and the Orca plugin build it. The functions bundle (Node, ESM) takes the renderer's
// merge alone, as its index brings the canvas and its stylesheets, which the functions never draw,
// and yaml's ESM build: its CommonJS build, which Node's condition picks, calls
// `require("process")`, which an ESM bundle cannot.
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

export { editorBundle as confluenceEditorBundle } from "business-model-canvas-ide-editor/esbuild";

const require = createRequire(import.meta.url);

export const confluenceFunctionsBundle = {
  alias: {
    yaml: resolve(dirname(require.resolve("yaml/package.json")), "browser/index.js"),
    "@miragon/business-model-canvas-renderer": fileURLToPath(
      new URL("../../packages/renderer/src/collaborative/merge.ts", import.meta.url),
    ),
  },
};

/** The notation's icon for Confluence (the macro, its settings, the space page): the Miragon Komet, as the modeler has no icon of its own yet. */
export const confluenceIcon = fileURLToPath(
  new URL("../webapp/public/miragon-komet-blau.svg", import.meta.url),
);

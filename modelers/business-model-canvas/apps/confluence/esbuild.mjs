// The canvas's esbuild options for Confluence: the editor bundle is the IDE editor's (Geist as data
// URLs). The functions bundle (Node, ESM) takes yaml's ESM build: its CommonJS build, which Node's
// condition picks, calls `require("process")`, which an ESM bundle cannot.
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";

export { editorBundle as confluenceEditorBundle } from "business-model-canvas-ide-editor/esbuild";

const require = createRequire(import.meta.url);

export const confluenceFunctionsBundle = {
  alias: { yaml: resolve(dirname(require.resolve("yaml/package.json")), "browser/index.js") },
};

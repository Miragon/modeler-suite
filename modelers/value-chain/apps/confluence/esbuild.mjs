// The diagram's esbuild options for a Confluence editor bundle: the IDE editor's, as the VS Code
// webview and the Orca plugin build it.
import { fileURLToPath } from "node:url";
export { editorBundle as confluenceEditorBundle } from "value-chain-ide-editor/esbuild";

/** The notation's icon for Confluence (the macro, its settings, the space page): the modeler's own, from its VS Code extension. */
export const confluenceIcon = fileURLToPath(
  new URL("../vscode/media/icons/value-chain-light.svg", import.meta.url),
);

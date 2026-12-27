// The board's esbuild options for a Confluence editor bundle: the IDE editor's, as the VS Code
// webview and the Orca plugin build it.
import { fileURLToPath } from "node:url";
export { editorBundle as confluenceEditorBundle } from "event-storming-ide-editor/esbuild";

/** The notation's icon for Confluence (the macro, its settings, the space page): the modeler's own, from its VS Code extension. */
export const confluenceIcon = fileURLToPath(
  new URL("../vscode/media/icons/event-storming-light.svg", import.meta.url),
);

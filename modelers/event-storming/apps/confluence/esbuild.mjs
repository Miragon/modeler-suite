// The board's esbuild options for a Confluence editor bundle: the IDE editor's, as the VS Code
// webview and the Orca plugin build it.
import { fileURLToPath } from "node:url";
export { editorBundle as confluenceEditorBundle } from "event-storming-ide-editor/esbuild";

/** The notation's icon for Confluence (the macro, its settings, the space page): the modeler's own, from its VS Code extension. */
export const confluenceIcon = fileURLToPath(
  new URL("../vscode/media/icons/event-storming-light.svg", import.meta.url),
);

/**
 * The functions (Node) take the renderer's merge alone: the renderer's index brings diagram-js and
 * its stylesheets, which the functions never draw, and a module that touched the DOM on import
 * would break every tool and the page export.
 */
export const confluenceFunctionsBundle = {
  alias: {
    "@miragon/event-storming-renderer": fileURLToPath(
      new URL("../../packages/renderer/src/collaborative/merge.ts", import.meta.url),
    ),
  },
};

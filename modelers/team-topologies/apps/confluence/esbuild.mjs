// The diagram's esbuild options for a Confluence editor bundle: the IDE editor's, with React's
// production build, as the Orca plugin builds it.
import { fileURLToPath } from "node:url";
import { editorBundle } from "team-topologies-ide-editor/esbuild";

export const confluenceEditorBundle = {
  ...editorBundle,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
};

/** The notation's icon for Confluence (the macro, its settings, the space page): the modeler's own, from its VS Code extension. */
export const confluenceIcon = fileURLToPath(
  new URL("../vscode/media/icons/team-topologies-light.svg", import.meta.url),
);

/**
 * The functions (Node) take the renderer's merge alone: the renderer's index brings diagram-js and
 * its stylesheets, which the functions never draw, and a module that touched the DOM on import
 * would break every tool and the page export.
 */
export const confluenceFunctionsBundle = {
  alias: {
    "@miragon/team-topologies-renderer": fileURLToPath(
      new URL("../../packages/renderer/src/collaborative/merge.ts", import.meta.url),
    ),
  },
};

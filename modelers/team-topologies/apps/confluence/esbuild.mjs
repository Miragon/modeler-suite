// The diagram's esbuild options for a Confluence editor bundle: the IDE editor's, with React's
// production build, as the Orca plugin builds it.
import { editorBundle } from "team-topologies-ide-editor/esbuild";

export const confluenceEditorBundle = {
  ...editorBundle,
  define: { "process.env.NODE_ENV": JSON.stringify("production") },
};

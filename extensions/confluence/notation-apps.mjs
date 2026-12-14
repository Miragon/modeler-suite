// The notations the app carries: each a modeler's `apps/confluence` workspace, which exports
// `./notation` (confluenceNotation), `./editor` (createConfluenceEditor) and `./esbuild`
// (confluenceEditorBundle, confluenceIcon; confluenceFunctionsBundle where the functions need
// options of their own). Adding a notation is a line here and its modules in manifest.yml, which build.mjs checks.
export const notationApps = [
  "event-storming-confluence",
  "wardley-maps-confluence",
  "team-topologies-confluence",
  "context-maps-confluence",
  "value-chain-confluence",
  "business-model-canvas-confluence",
];

// "@miragon/modeler-shell/testing/orca-editor-bundle": a modeler's built Orca plugin under Orca's
// frame CSP, for the kit's `csp` case (Node, next to Playwright).
export type {
  OrcaEditorBundleOptions,
  OrcaEditorBundlePage,
  OrcaEditorBundleRoute,
} from "./testing/orca-editor-bundle.js";
export {
  ORCA_EDITOR_BUNDLE_ORIGIN,
  openOrcaEditorBundle,
  orcaEditorHtml,
} from "./testing/orca-editor-bundle.js";
export {
  ShippedOrcaEditor,
  type ShippedOrcaEditorOptions,
} from "./testing/playwright/shipped-orca-editor.js";

import type { ModelerEditorOptions, ProblemCounts } from "@miragon/modeler-shell/vscode/extension";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";

export const MAP_VIEW_TYPE = "contextMaps.editor";

/** The `<title>` of the webview document, the same in the `.cm` and the `.cm.png` editor. */
export const WEBVIEW_TITLE = "Context Maps Diagram";

/** The text of a new, empty map, as "New Context Maps Diagram" and an empty PNG start it. */
export const NEW_MAP_TEXT = contextMapsNotation.newModelText("New context map");

/** The problems pill's counts of a map's findings, as the `.cm` editor counts them. */
export function problemCounts(
  findings: ReturnType<typeof contextMapsNotation.findings>,
): ProblemCounts {
  const errors = findings.filter((finding) => finding.severity === "error").length;
  return { count: findings.length, errors };
}

/** Undefined when the map is not empty: the example never replaces content. */
export function exampleInsertedInto(documentText: string): string | undefined {
  const inserted = contextMapsNotation.withExampleInserted(documentText);
  return inserted === documentText ? undefined : inserted;
}

/**
 * The map editor's options that need no `vscode` runtime, so the e2e test page runs the same
 * document plumbing against the shell's VS Code stub.
 */
export const MAP_EDITOR_OPTIONS = Object.freeze({
  viewType: MAP_VIEW_TYPE,
  title: WEBVIEW_TITLE,
  themes: contextMapsNotation.themes,
  presence: { cursors: true },
  insertExample: exampleInsertedInto,
}) satisfies ModelerEditorOptions;

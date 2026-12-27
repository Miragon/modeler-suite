import { LabelEditor } from "@miragon/modeler-shell/testing";

/**
 * The shell kit's `labelEditor`, the way a user edits a label: a double-click on a sticky opens its
 * editor, which selects the text, and the typed text replaces it.
 */
export function stickyLabelEditor(): LabelEditor {
  return new LabelEditor({ editor: ".diagram-label-editor" });
}

import { LabelEditor } from "@miragon/modeler-shell/testing";

/**
 * The shell kit's `labelEditor`: a double-click on a step or an organizational unit opens its
 * label editor, diagram-js's direct editing, and the typed text goes after the label.
 */
export function diagramLabelEditor(): LabelEditor {
  return new LabelEditor({ editor: ".djs-direct-editing-content" });
}

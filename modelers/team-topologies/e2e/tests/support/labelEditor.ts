import { LabelEditor } from "@miragon/modeler-shell/testing";

/**
 * The kit's `labelEditor`: a double-click on a team opens the canvas's label editor
 * (TtLabelEditing), then a name no team holds yet is typed over the selected one, without a commit.
 */
export function teamLabelEditor(): LabelEditor {
  return new LabelEditor({
    elements: '.djs-container .djs-shape[data-element-id^="team_"]',
    editor: "textarea.tt-label-editor",
    draft: (opening) => `Renamed team ${opening}`,
  });
}

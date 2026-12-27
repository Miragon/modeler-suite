import { LabelEditor } from '@miragon/modeler-shell/testing';

/**
 * The kit's `labelEditor`: a double-click on a node opens its label editor, then a label the node
 * does not hold yet is typed over the selected text, without committing.
 */
export function nodeLabelEditor(): LabelEditor {
  return new LabelEditor({
    elements: '.djs-container .djs-shape[data-element-id]',
    editor: 'textarea.diagram-label-editor',
    draft: (opening) => `Renamed ${opening}`,
  });
}

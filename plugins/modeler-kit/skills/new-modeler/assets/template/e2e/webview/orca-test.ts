import { OrcaEditorTestPage } from '@miragon/modeler-shell/testing/orca-stub';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';

await new OrcaEditorTestPage({
  documents: {
    example: diagramNotation.exampleText,
    empty: diagramNotation.newModelText('New diagram'),
    blank: '',
  },
  loadEditor: async () => (await import('@miragon/__NOTATION__-orca/editor')).editor,
}).start();

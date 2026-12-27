import { VsCodeWebviewTestPage } from '@miragon/modeler-shell/testing/vscode-stub';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import { DIAGRAM_EDITOR_OPTIONS } from '__REPO__/editor-options';

// `?document=empty` is the file the "New Empty Diagram" command writes, `?document=blank` a file of
// zero bytes; `?host` runs the extension's document plumbing in the page as well.
await new VsCodeWebviewTestPage({
  documents: {
    example: diagramNotation.exampleText,
    empty: diagramNotation.newModelText('New diagram'),
    blank: '',
  },
  themes: diagramNotation.themes,
  editor: { options: DIAGRAM_EDITOR_OPTIONS, path: '/order-fulfilment.__EXT__' },
  loadWebview: async () => (await import('__REPO__/webview')).webview,
}).start();

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type * as vscode from 'vscode';
import { DIAGRAM_VIEW_TYPE } from '../src/diagramEditorOptions.js';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import { activate } from '../src/extension.js';
import { FakeUri, fakeVsCode } from './fakeVsCode.js';

const EXAMPLE_DIAGRAM = diagramNotation.exampleText;
const EMPTY_DIAGRAM = diagramNotation.newModelText('New diagram');

vi.mock('vscode', async () => (await import('./fakeVsCode.js')).vscodeModule);

/** The save dialog's file type: a computed key, so the name may hold a space. */
const FILE_TYPE = '__DISPLAY_NAME__';
const subscriptions: Array<{ dispose(): unknown }> = [];

beforeEach(() => {
  fakeVsCode.reset();
  activate({
    extensionUri: FakeUri.file('/extension'),
    subscriptions,
  } as unknown as vscode.ExtensionContext);
});
afterEach(() => {
  for (const subscription of subscriptions.splice(0)) subscription.dispose();
  vi.restoreAllMocks();
});

function writtenTexts(): Array<[string, string]> {
  return fakeVsCode.writtenFiles.map(({ path, bytes }) => [path, Buffer.from(bytes).toString()]);
}

describe('New Empty Diagram and New Diagram from Example', () => {
  it.each([
    ['__NOTATION__.newDiagram', EMPTY_DIAGRAM],
    ['__NOTATION__.newDiagramFromExample', EXAMPLE_DIAGRAM],
  ])(
    '%s writes a new file where the user says and opens it in the diagram editor',
    async (command, text) => {
      fakeVsCode.setWorkspaceFolder('/workspace');
      const target = FakeUri.file('/workspace/orders.__EXT__');
      fakeVsCode.answer({ saveDialog: target });

      await fakeVsCode.runCommand(command);

      expect(fakeVsCode.saveDialogs).toEqual([
        {
          title: 'New __DISPLAY_NAME__ Diagram',
          saveLabel: 'Create diagram',
          filters: { [FILE_TYPE]: ['__EXT__'] },
          defaultUri: FakeUri.file('/workspace/untitled.__EXT__'),
        },
      ]);
      expect(writtenTexts()).toEqual([['/workspace/orders.__EXT__', text]]);
      expect(fakeVsCode.executedCommands).toEqual([['vscode.openWith', target, DIAGRAM_VIEW_TYPE]]);
    },
  );

  it('writes and opens nothing when the save dialog is dismissed', async () => {
    await fakeVsCode.runCommand('__NOTATION__.newDiagramFromExample');

    expect(fakeVsCode.writtenFiles).toEqual([]);
    expect(fakeVsCode.executedCommands).toEqual([]);
  });

  it('says in its own words when the file cannot be written, and opens nothing', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    fakeVsCode.answer({
      saveDialog: FakeUri.file('/workspace/orders.__EXT__'),
      writeError: new Error('EROFS: read-only file system'),
    });

    await fakeVsCode.runCommand('__NOTATION__.newDiagram');

    expect(fakeVsCode.notifications).toEqual([
      {
        severity: 'error',
        message: "Couldn't create orders.__EXT__. Try again, or choose another folder.",
        items: [],
      },
    ]);
    expect(fakeVsCode.executedCommands).toEqual([]);
  });
});

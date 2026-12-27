import type { NotationDescriptor } from '@miragon/modeler-api';
import { NewDiagram } from '../new-model.js';
import { DiagramReading } from './diagram-reading.js';
import { DiagramExample, EXAMPLE_DIAGRAM } from './example.js';
import { DiagramTextMerge } from './merge.js';
import { THEMES } from './themes.js';

/**
 * __DISPLAY_NAME__ as a host without a canvas needs it: the VS Code extension's side, the Orca
 * plugin's merge, agents. The renderer and every app read it, so none keeps a copy of the example.
 */
export const diagramNotation: NotationDescriptor = {
  id: '__NOTATION__',
  name: '__DISPLAY_NAME__ diagram',
  collectionName: '__DISPLAY_NAME__',
  fileSuffixes: ['.__EXT__'],
  themes: THEMES,
  exampleText: EXAMPLE_DIAGRAM,
  newModelText: (title) => new NewDiagram(title).text(),
  withExampleInserted: (text) => new DiagramExample(text).insertedIntoDocument(),
  merge: (lastSyncedText, externalText, draftText) =>
    new DiagramTextMerge(lastSyncedText, externalText, draftText).merged(),
  findings: (text) => new DiagramReading(text).findings(),
  outline: (text) => new DiagramReading(text).outline(),
};

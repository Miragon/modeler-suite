// Geist and Geist Mono, bundled: no font CDN (offline use, GDPR).
import '@fontsource-variable/geist/wght.css';
import '@fontsource-variable/geist-mono/wght.css';
// The renderer's stylesheet (the vendored tokens, diagram-js.css, the canvas mapping), then the
// chrome's. Imported by name: the production build drops the renderer entry's own CSS import, since
// the package declares only its CSS files as side effects.
import '@miragon/__NOTATION__-renderer/assets/__NOTATION__.css';
import '@miragon/modeler-shell/shell.css';
import {
  SHORTCUTS_KEY,
  createShortcutsDialog,
  diagramMenu,
  diagramShortcuts,
} from '@miragon/__NOTATION__-renderer';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import { startWebModeler } from '@miragon/modeler-shell/web';
import { DiagramCanvas, PICTURE_BACKGROUND } from './diagram-canvas.js';
import { START_SCREEN } from './start-screen.js';

const REPOSITORY_URL = 'https://github.com/Miragon/__REPO__';

const root = document.getElementById('app');
if (!root) throw new Error('index.html has no #app root.');

// Everything that is not about the notation comes from the shell: the chrome of guide §5.2, the
// share link, Open and the drop zone, the exports, the problems and the start screen.
const app = await startWebModeler(root, {
  notation: diagramNotation,
  canvas: (chrome) => new DiagramCanvas(chrome),
  startScreen: { ...START_SCREEN, komet: '/miragon-komet-blau.svg' },
  documentNoun: 'diagram',
  newTitle: 'New diagram',
  fileTypes: ['.__EXT__', '.txt', 'text/plain'],
  fileBase: '__NOTATION__-diagram',
  pictureBackground: PICTURE_BACKGROUND,
  legal: { links: [{ label: 'GitHub', href: REPOSITORY_URL }] },
  // The diagram's own entries: its exports and the keyboard shortcuts.
  menu: (started) =>
    diagramMenu({
      exports: {
        png: { onSelect: () => void started.exportPicture('png') },
        svg: { onSelect: () => void started.exportPicture('svg') },
        text: { onSelect: () => started.exportText(), shortcut: started.saveShortcut },
      },
      showKeyboardShortcuts: () =>
        void started.shell.showShortcutsDialog(
          diagramShortcuts(started.shell, { shortcutsKey: SHORTCUTS_KEY, fileKeys: true }),
        ),
      shortcutsKey: SHORTCUTS_KEY,
    }),
  // Guide §8 (design system 1.23.0): an empty diagram after the start screen shows the empty-file
  // hint, without "Insert example": the File group's "Show example" opens the example.
  chrome: { emptyHint: {} },
});

// "?" opens the shortcuts dialog from anywhere but a text field, another dialog and the start
// screen; the listener goes with the diagram.
const shortcutsKey = createShortcutsDialog(app.shell, {
  shortcutsKey: SHORTCUTS_KEY,
  fileKeys: true,
});
app.canvas.diagram.on('diagram.destroy', () => shortcutsKey.destroy());

/** For the e2e suite and the console: the app, its shell, its canvas and its teardown. */
Object.assign(globalThis, { app });

# @miragon/modeler-shell

The shared, framework-free chrome around the Miragon modelers: the menu button with its
dropdown, the horizontal palette skin, the chrome tooltip, the zoom panel with its keys and fit, the
problems pill, the status box, the empty-file hint, legend and inspector slots, the plumbing to a
VS Code webview, the web-app chrome (primary action, legal line, File and Appearance groups,
problems list, toasts, empty-state card, drop zone, the web app's mode), the modal dialog with the
"Keyboard shortcuts…" dialog on it, which also opens without a mounted shell, and the PNG export. One
implementation for every modeler and every host (VS Code webview, web app, embedded in a foreign
page), so the chrome looks and behaves the same everywhere. The board, on React Flow, keeps a
toolbar of its own beside it, a deviation with an end ([its guide][board-deviations]).

- **Look and behaviour** follow the Miragon design system, guide
  [`modeler-design-system.md`][guide] §5, §6, §8, §9, §11, §12 and §13.3 to §13.5 (skill
  `miragon-brand:modeler-tool-design`; the repository is private, the link opens for Miragon staff).
- **Mechanics** (diagram-js services, VS Code quirks, why things are done the way they are) are in
  the [implementation notes][notes].
- **API**: every entry point, type and rule in [API.md][api].
- **Plan**: Phase 4 of [Miragon/modeler-suite#4](https://github.com/Miragon/modeler-suite/issues/4); the
  Event Storming modeler is the pilot.

Zero runtime dependencies: diagram-js services are typed structurally, the `vscode` namespace and
Playwright's `page` and `test` are passed in, nothing is imported at runtime. Only the smoke-test
driver `./testing/vscode-electron` loads `playwright-core` and `@vscode/test-electron`, optional peer
dependencies that nobody installs who does not use it, and the page objects of `./testing` take
Playwright's types from `playwright-core`, types only; its Docker command,
`modeler-shell-vscode-docker`, needs only Node and Docker. The stylesheet reads only the design
system's `--cd-ui-*` roles and `--cd-shell-*` sizes. All texts are English by default and overridable through
one messages table; numbers go through `Intl` in the UI language.

## Install

```sh
npm i --save-exact @miragon/modeler-shell
```

The modeler brings what the shell styles against and draws into:

- **diagram-js** 15.28 or later (directly or through its renderer);
- **the design tokens**: `cd-tokens.generated.css` (and `cd-tokens.generated.json` where scripts
  need values) of the design system, 1.12.0 or later (the release with the `shell` group). Copy
  both unchanged from the skill's `assets/` or from
  <https://corporate-identity.netlify.app/brand/cd-tokens.generated.css> and
  <https://corporate-identity.netlify.app/brand/cd-tokens.generated.json>, mark them as generated,
  and re-copy instead of editing. The shell ships no tokens and never forks a value;
- **the fonts** Geist and Geist Mono, bundled locally, for example `@fontsource-variable/geist` and
  `@fontsource-variable/geist-mono` (no CDN);
- for `./vscode/extension`: **VS Code 1.90 or later**, whose extension host runs Node 20 (the global
  `crypto` that `createNonce` uses and the global `atob` of `exportToFile`; the types are tested
  against `@types/vscode` 1.96). Declare `engines.vscode` accordingly and target `node20` in the
  extension-host bundle.

Stylesheets, in this order. The tokens come first, unless the renderer's stylesheet already imports
them (Event Storming's does), and are never loaded twice:

```ts
import "./theme/cd-tokens.generated.css"; // vendored, unchanged, first; left out when the renderer CSS brings it
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "diagram-js/assets/diagram-js.css"; // usually through the renderer's CSS
import "@miragon/<notation>-renderer/…css";
import "@miragon/modeler-shell/shell.css"; // last
```

The shell computes fit insets, breakpoints and layers from its own copy of the sizes (`SHELL`), while
its stylesheet reads the vendored `--cd-shell-*` tokens. Pin the two together in a unit test (Vitest
or `node:test`), not in the e2e suite, since the check is pure data:

```ts
// test/tokens.sync.test.ts
import { SHELL, SHELL_TOKENS, shellSizesFromTokens } from "@miragon/modeler-shell/core";

expect(SHELL).toEqual(shellSizesFromTokens(vendoredTokens.shell));
expect(Object.keys(vendoredTokens.shell)).toEqual(
  expect.arrayContaining(Object.values(SHELL_TOKENS)),
);
```

| Entry                                            | For                                                                                 |
| ------------------------------------------------ | ----------------------------------------------------------------------------------- |
| `@miragon/modeler-shell`                         | `mountShell`, the dialogs, icons, and everything of `./core`                        |
| `@miragon/modeler-shell/core`                    | DOM-free: fit math, keymap, zoom readout, appearance, sizes                         |
| `@miragon/modeler-shell/diagram-js`              | `shellModule`, the viewport, `connectDiagramJs`                                     |
| `@miragon/modeler-shell/vscode/extension`        | webview HTML with CSP and nonce, theme bridge, document plumbing, file commands     |
| `@miragon/modeler-shell/vscode/webview`          | `mountVsCodeShell`, appearance handler, webview state, document sync (0.8)          |
| `@miragon/modeler-shell/export`                  | the PNG export: `svgToPng`, its labels in Geist                                     |
| `@miragon/modeler-shell/testing`                 | the Playwright-driven shell conformance kit, page objects and fixtures (0.18)       |
| `@miragon/modeler-shell/testing/vscode-stub`     | a stand-in for VS Code around a webview test page and, since 0.8, for its documents |
| `@miragon/modeler-shell/testing/vscode-electron` | smoke tests of the modeler's extension in a real VS Code                            |
| `@miragon/modeler-shell/shell.css`               | every style of the shell                                                            |

TypeScript: every entry resolves under `moduleResolution` `node16`, `bundler` and `node10`, and
every optional input field accepts `undefined`, so a modeler compiling with
`exactOptionalPropertyTypes` forwards optional values as they are.

## Usage in a VS Code webview

Extension host (0.8). The extensions of all eight modelers register their text editors this way:
Wardley Maps (`apps/vscode/src/mapEditor.ts` and `extension.ts`, shown here in one piece, its export
and "New …" on the file commands of 0.9), Event Storming (`boardEditor.ts`), Team Topologies
(`diagramEditor.ts`), Context Maps (`mapEditor.ts`), Value Chain (`diagramEditor.ts`), C4
(`diagramEditor.ts`, one editor for `.c4` and one for `.dsl`), Business Model Canvas
(`diagramEditor.ts`) and the board (`boardEditor.ts`). Only the PNG editors, Context Maps'
`.cm.png` and Team Topologies' `.tt.png` / `.ttm.png`, stay outside the plumbing: binary custom
editors with a document of their own.

```ts
import * as vscode from "vscode";
import {
  IMAGE_EXPORT_KINDS,
  exportToFile,
  registerModelerEditor,
  registerNewDocumentCommand,
  type DocumentWebviewMessage,
} from "@miragon/modeler-shell/vscode/extension";

// the webview's messages: the shell's document sync plus the modeler's export
type WebviewToHost =
  | DocumentWebviewMessage
  | {
      type: "export";
      format: "png" | "svg" | "png-transparent";
      data: string;
      fontFallback?: boolean;
    };

// activate(): the custom text editor, its HTML, theme bridge, document sync and problems pill
const editors = registerModelerEditor<vscode.TextDocument, WebviewToHost>(vscode, context, {
  viewType: "wardley.mapEditor", // contributes.customEditors
  title: "Wardley Map",
  themes: ["light"], // until the shared dark-mode release of the modelers
  insertExample: withExampleInserted, // the empty-file hint's "Insert example", one undo step
  diagnostics: {
    // the notation finds its own problems, fills its DiagnosticCollection and counts them
    refresh: (document: vscode.TextDocument) => ({ count: refresh(document), errors: 0 }),
  },
  // 0.9: the save dialog beside the map, the write and "Exported map.png." with Reveal in Finder
  onMessage: (message, editor) =>
    message.type === "export"
      ? exportToFile(vscode, {
          kind: IMAGE_EXPORT_KINDS[message.format],
          data: message.data,
          sourceUri: editor.document.uri,
          defaultName: "wardley-map",
          fontFallback: message.fontFallback === true,
          platform: process.platform,
        })
      : undefined,
});
context.subscriptions.push(
  editors,
  // 0.9: "New Wardley Map from Example" saves the example as a new file and opens it in the editor
  registerNewDocumentCommand(vscode, "wardley.newMapFromExample", {
    viewType: "wardley.mapEditor",
    text: EXAMPLE_MAP,
    title: "New Wardley Map",
    saveLabel: "Create map",
    filters: { "Wardley Map": ["wmap", "owm"] },
    defaultFileName: "wardley-map.wmap",
  }),
);
// Command Palette: editors.runCommand("fitView") posts to the focused editor;
// editors.revealActiveDocument() shows the one focused last (Open Source to the Side)
```

`registerModelerEditor` registers the custom editor with `retainContextWhenHidden` (a hidden tab
keeps document, view and selection), writes `renderWebviewHtml`'s document around `dist/webview.js`
and `dist/webview.css` (script, stylesheet and font files; `dist` is the only resource root) and
connects the theme bridge to each panel. It answers `ready` with the text, writes every `edit` of
the canvas as one minimal line edit, so each canvas change is one undo step of the document and a
side-by-side text editor keeps its cursor, and posts every other change (typing, Git, undo) as an
`update`. Its own edits come back as echoes it does not post. The parts are exported on their own
as well (`createDocumentWriter`, `minimalLineEdit`, `renderWebviewHtml`, `connectThemeBridge`), for
an editor the plumbing does not cover, such as a PNG editor. `NotationDiagnostics` is the
`diagnostics` of a notation with a `NotationDescriptor` (`@miragon/modeler-api`):
`new NotationDiagnostics(vscode, eventStormingNotation, "event-storming")` puts the descriptor's
findings into the Problems view, each with its code, on its range or its line, and counts the
pill's errors. A bridge's disposable is only for ending
it before the panel closes; never push it into `context.subscriptions`, which would keep one dead
bridge per opened editor until the extension deactivates.

The file commands (0.9) are the save dialogs around the editor (guide §13.5). `exportToFile`
suggests the document's name beside it, writes the file the webview rendered and names it in a
notification with the action that shows it, labelled like VS Code ("Reveal in Finder"), or reports
a file it cannot write. `registerNewDocumentCommand` registers "New …" or "New … from Example": a
save dialog in the first workspace folder, the empty document or the example written as a real
file, opened with `vscode.openWith` in the modeler. The modeler names its export kinds (the image
kinds are `IMAGE_EXPORT_KINDS`), its commands and its example.

`EditorCommandTargets` (0.18) finds the document a command such as "Open Source to the Side"
means: `resourceOf(argument)` is the URI an editor title button or the explorer passes, and
`revealRestoredTab(viewType)` shows a tab of the modeler that VS Code restored after a reload and
has not resolved yet. In the webview, `new ExportedBlob(png).base64()` turns a picture into the
Base64 of the `export` message, for a webview that posts it without `vsCodeEditorHost`.

Live presence (after 0.19.0): with `presence: { cursors: true }` in its options, an editor on a
document designIQ holds a live room of shows the other clients' pointers and selections, with
their names and colours, an agent dashed, and shares its own pointer and selection there
(`presence: {}` shares and shows the selections only). The extension looks up designIQ's API
(`miragon-gmbh.design-iq`) by the recipe of its vendored `design-iq-api.d.ts`: it activates
designIQ only for a `designiq:` document and treats every miss as no presence. The editor shares
while its panel is visible and withdraws when it is hidden or closed, never on a loss of focus. In
the page `vsCodeEditorHost()` hands the room to `mountIdeEditor`, which publishes the contract's
`elements.selection()` and the pointer over the canvas, and draws the peers on an HTML layer
beside the canvas's SVG, so no export takes them along. Nothing of it touches the
document or its history. The modeler adds no setting: sharing is designIQ's
(`designiq.presence.shareSelection`). The details are in [API.md][api].

Bundle the fonts as files next to the webview bundle, not as data URLs: with esbuild
`loader: { ".woff2": "file", ".woff": "file" }` and `assetNames: "fonts/[name]-[hash]"` the browser
fetches only the subsets a page's `unicode-range` needs (Geist Mono alone brings six; inlined they
roughly double the webview CSS). The CSP of `renderWebviewHtml` allows fonts from `cspSource`, and
`dist` is in `localResourceRoots`. A webview that bundles zod 4 runs `z.config({ jitless: true })` in
a module it imports before any schema module: the CSP forbids eval, zod probes once for eval when it
builds its first object schema, and the browser reports that caught `new Function` as a
`securitypolicyviolation`; under `jitless` zod skips the probe.

Webview:

```ts
import { INVALID_STATUS_DELAY_MS } from "@miragon/modeler-shell";
import { connectDiagramJs, shellModule } from "@miragon/modeler-shell/diagram-js";
import {
  connectDocumentSync,
  mountVsCodeShell,
  ShellStateStore,
  type DocumentImportContext,
} from "@miragon/modeler-shell/vscode/webview";

const vscode = acquireVsCodeApi();
const shellState = ShellStateStore.of(vscode);
const stored = shellState.read();

// The diagram first: a modeler keyboard on document must run before the shell's key listener.
// A renderer that builds its diagram lazily builds it now; width and height follow the shell's slot.
// A renderer with its own Cmd/Ctrl+Z binding turns it off here, because VS Code's document history
// owns undo (Event Storming: createCollaborativeModeler({ undoRedoKeys: false }), see API.md).
const modeler = new Modeler({ width: "100%", height: "100%", additionalModules: [shellModule] });
modeler.get("canvas");
const shell = mountVsCodeShell(document.getElementById("app")!, {
  themes: ["light"],
  canvas: modeler.container,
  menu: {
    model: [/* Level; Type captions with keepEnabledWhenReadOnly, a view toggle */],
    export: [/* Export as PNG, SVG */],
    help: [/* Keyboard shortcuts…: shell.showShortcutsDialog(the renderer's shortcut groups) */],
  },
  legend: {
    render: renderLegend,
    open: stored.legendOpen,
    onToggle: (open) => shellState.write({ legendOpen: open }),
  },
  problems: { onActivate: () => sync.showProblems() },
  emptyHint: { onInsertExample: () => sync.insertExample() },
});
const connection = connectDiagramJs(shell, modeler, {
  // the tight bounds of the content, no padding: the shell's fit insets are the only margin
  contentBounds: () => elementBounds(), // undefined while there is nothing to fit
  isEmpty: () => elementCount() === 0, // cheap: no export, no validation
});
const { viewport } = connection;
shellState.persistView(viewport); // writes the view once it rested, not on every frame

// The sync runs one import at a time; true when the canvas shows the text, false when it refused it.
async function importText(text: string, { first, reconciledText }: DocumentImportContext) {
  if (!first && sameText(text, reconciledText)) return true; // only formatting differs (a save)
  const keep = first ? undefined : viewport.getViewbox();
  try {
    await modeler.importDSL(text);
    lockCanvas(false);
    shell.setReadOnly(false);
    shell.setStatus(null);
    if (keep) viewport.restore(keep);
    else if (first && stored.view) viewport.setState(stored.view);
    viewport.afterImport(); // first content fits, an empty file shows 100 %, the hint follows by itself
    return true;
  } catch {
    // locked at once, visible after 800ms without a valid import (no flicker while typing)
    lockCanvas(true); // the modeler's own lock: context pad, move, resize, delete, paste, label editor
    shell.setReadOnly(true, { delayMs: INVALID_STATUS_DELAY_MS });
    shell.setStatus(
      { severity: "danger", text: shell.messages.invalidFile("Event Storming board") },
      { delayMs: INVALID_STATUS_DELAY_MS },
    );
    return false;
  }
}

// Posts `ready` and answers init, update, problems and commands; connect it last.
const sync = connectDocumentSync({
  api: vscode,
  importText,
  exportText: () => modeler.exportDSL(), // Wardley patches its text instead, keeping comments
  canWrite: () => !shell.isReadOnly(), // the canvas shows the last valid text: never write it
  onProblems: (counts) => shell.setProblems(counts),
  commands: { fitView: () => viewport.fit() /* , exports */ },
});
// an edit only when the text differs; a contract modeler hands it to onContentChanged instead
modeler.on("commandStack.changed", sync.pushEdit);

// For the e2e test page below; the bundle publishes nothing on window.
export const webview = { shell, modeler, connection, ready: sync.ready };
```

The content bounds come from `contentBounds`, or, since 0.4, from the renderer's contract
instance: with a renderer on `@miragon/modeler-api` 1.3, `connectDiagramJs(shell, diagram, { modeler })`
(`modeler` from `createCollaborativeModeler(…)`, `diagram` its diagram-js instance) fits to the
contract's `contentBounds()`, so the host needs to know none of the renderer's services. An explicit
`contentBounds` still wins, for a renderer before 1.3 or a host that fits to other bounds; a host may
pass both while its renderer is on 1.2 and drop its own once the renderer reports them.

The legend starts closed in every container, on a phone as on a wide desktop (guide §5.10). The
shell decides that alone, and the host only remembers the user's choice: it passes the stored state
as `legend.open` (the webview state here, `localStorage` in a web app) and writes each change from
`onToggle`. A stored state wins at any size. 0.7 removed `legendStartsOpen`, deprecated since 0.5.

`mountVsCodeShell` stops every key the webview handles on `document`, before VS Code's listener on
`window` forwards it to the workbench, and keeps the webview in the mode the extension resolved: a
modeler declaring `["light"]` stays light under any VS Code theme, high contrast passes, and VS
Code's `workbench.reduceMotion` stops the chrome's animations. Undo and redo on the canvas go to VS
Code (the shell keeps diagram-js's bindings off them), so a modeler's own keyboard binds no Cmd/Ctrl+Z
in the webview either. Keys the canvas uses act only there: Cmd/Ctrl+A on the canvas selects every
element (or is at least prevented), so VS Code's Select All never selects the chrome. The modeler's
keyboard also ignores keys with `defaultPrevented` and keys from outside the canvas container, and
puts no `tabindex` on it.

`shell.setReadOnly(true)` locks the palette (all but Lasso and Hand) and the Model entries of the
menu. View toggles stay usable: the shell's Legend checkbox and the legend's close button, and every
entry with `keepEnabledWhenReadOnly` (guide §13.5 since design system 1.13.0). The canvas itself is the modeler's to lock: no context pad, move,
resize, delete, paste or label editor. The Help group's "Keyboard shortcuts…" opens
`shell.showShortcutsDialog(groups)` (0.7): the modeler hands its shortcut groups as data, the
shell puts the chrome's zoom and fit keys at the top of the View group, shows the modal dialog of
guide §8 and removes it with `shell.destroy()`. A host without a mounted shell (an embedding page)
opens the same dialog with `showShortcutsDialog(groups, { container })`. Content the modeler adds
to `shell.root` itself (a dialog of its own) is the modeler's: it removes it in its own teardown,
for example on `diagram.destroy`, since `shell.destroy()` removes only what the shell added. The complete Event
Storming extension on the document plumbing, with its export through `exportToFile`, is in
[API.md][api]. Since 0.8 the document sync, the undo through the document and the problems pill
are the shell's (`registerModelerEditor` and `connectDocumentSync`); the extensions of all eight
modelers use them for every editor but the two PNG editors (`.cm.png`, `.tt.png` / `.ttm.png`),
and the modeler keeps its diagnostics. The save dialogs of its exports and "New …" commands are
the shell's since 0.9 (`exportToFile`, `registerNewDocumentCommand`): the five extensions of that
time moved to them in [#503](https://github.com/Miragon/modeler-suite/pull/503), and all eight
use them today, the board, which exports nothing, for "New …" alone.

## Usage in a web app

The page's head writes the mode before the first paint. A light-only modeler keeps
`<html lang="en" data-cd-theme="light">` static and lets the build put the metas and the contrast
line in place of a marker in `index.html`:

```ts
// vite.config.ts
import { webHeadMarkup } from "@miragon/modeler-shell/core";
import tokens from "./src/theme/cd-tokens.generated.json" with { type: "json" };

const themeColors = { light: tokens.fest["--cd-blau"], dark: tokens.dunkel["--cd-ui-grund"] };
const modePlugin = {
  name: "miragon-mode",
  transformIndexHtml: (html: string) =>
    html.replace("<!-- miragon-mode -->", webHeadMarkup({ themes: ["light"], themeColors })),
};
```

```ts
// src/main.ts
import {
  commandKeyLabel,
  defaultMessages,
  detectPlatform,
  mountShell,
  problemSummary,
} from "@miragon/modeler-shell";
import { connectDiagramJs, shellModule } from "@miragon/modeler-shell/diagram-js";

// The diagram first: a modeler keyboard on document must run before the shell's key listener.
const modeler = new Modeler({ width: "100%", height: "100%", additionalModules: [shellModule] });
modeler.get("canvas");
const platform = detectPlatform(navigator);
const shell = mountShell(document.getElementById("app")!, {
  host: "web",
  canvas: modeler.container,
  lang: "en",
  themes: ["light"], // with "dark": also appearance: { themeColors }, and the menu gets Appearance
  primary: { onSelect: share }, // "Share", top right; the label collapses before the palette moves
  legal: { links: [{ label: "GitHub", href: "https://github.com/Miragon/…" }] },
  file: {
    newDiagram: { onSelect: newDiagram },
    // ⌘O or Ctrl+O; also the start screen's "Open a file…" link
    open: {
      onSelect: pickFile,
      shortcut: commandKeyLabel("O", platform, defaultMessages.keyNames),
    },
    showExample: { onSelect: example },
  },
  menu: { model: [/* … */], export: [/* … */], help: [/* Keyboard shortcuts… */] },
  problems: { onSelectItem: (item) => selectElement(item.elementId) },
  legend: { render: renderLegend, open: storedLegendOpen(), onToggle: storeLegendOpen },
  emptyState: {
    title: "BPMN Modeler",
    text: "Start a new diagram, or explore the example.",
    komet: kometUrl, // the vendored, unchanged miragon-komet-blau.svg
    onNewDiagram: newDiagram,
    onShowExample: example,
  },
  dropZone: {
    accept: [".bpmn", "application/xml", "text/xml"],
    onDrop: ([file]) => openFile(file),
  },
});
const { viewport } = connectDiagramJs(shell, modeler, { contentBounds: () => elementBounds() });

// Every new document opens like the first, and the start screen goes with it.
async function openDocument(xml: string): Promise<void> {
  viewport.newDocument();
  const { warnings } = await modeler.importXML(xml);
  viewport.afterImport();
  shell.setEmptyState(false);
  shell.setProblems(
    problemSummary(warnings.map((warning) => ({ severity: "warning", message: warning.message }))),
  );
}

// A fresh visit without a document in the link shows the start screen.
if (!linkedDocument) shell.setEmptyState(true);
shell.toast({ status: "success", text: "Link copied" }); // after a share
```

`@miragon/modeler-shell/web` does all of this, and the rest of a web app that is not about its
notation, in one call: `startWebModeler(root, { notation, canvas, … })` takes the notation's
`NotationDescriptor` and a small adapter around the diagram (import and export as text, the SVG,
whether it is blank) and runs the documents with their replace-with-undo, the share link in the
address, Open… and the drop, Cmd/Ctrl+O and Cmd/Ctrl+S, the exports with their toasts, the problems
and the tab's title. See [API.md][api], "`./web`".

The `web` host renders the whole web column of guide §5.2: the primary action at the top right,
the legal line at the bottom left with pill and legend above it, the File group first and, for a
dark-capable modeler, the Appearance group in the menu, the problems list above the pill, toasts at
the bottom centre (announced through two live regions), the start screen and a page-wide drop zone.
It prevents the browser's page zoom for the chrome keys (outside text fields, modal dialogs and the
start screen) and fits with the web insets. The web app's
own menu, zoom, fit, toast, legal and empty-state markup goes away; what stays the modeler's is its
content: the share link, file reading, examples, the Model and Export entries and the shortcuts
dialog. See [API.md][api], "Web host (0.2)", and the complete Event Storming example there.

## Usage in a foreign page

`mountShell(container, { host: "embedded", themes: ["light"], canvas })` on an explicitly sized
container: the root carries the tool's `lang` itself, keys act only while the focus is inside the
modeler, and the page's `<html>` stays untouched. The root carries its own `data-cd-theme` (the
first of `themes`, light) and stays light inside a dark host page; it takes the page's
`data-cd-kontrast="hoch"` over from the nearest mode carrier above it. The host asks the renderer,
not the shell, for a mode through the optional `appearance` surface of `@miragon/modeler-api` 1.5,
and a light-only renderer draws light for every request, as the root does. The page's element
styles (`button { text-transform: uppercase }`) do not reach the chrome. The embedding host owns all
feedback (guide §5.2, §9): the feedback on an action belongs to the host that ran it, so the
contract plans no channel for messages to the host. The modeler shows no toasts there: since 0.8
`shell.toast()` shows nothing in the embedded host and returns an inert handle, as in the IDE host,
and the host shows the outcome of its save, export or share in its own UI. The pill opens the
problems list unless the modeler passes `problems.onActivate` (an embedding host with a list of its
own).

A page that embeds a modeler without mounting the shell still opens its "Keyboard shortcuts…"
dialog from the shell (0.7): `showShortcutsDialog(groups, { container })` with the renderer's
shortcut groups, `container` the element that holds the modeler, inside the page's themed area (its
mode, contrast and language), and `shell.css` loaded after the tokens. The dialog takes its sizes
from the content box of `container`, which needs no `container-type`, and never grows larger than
the window minus 32px. It centres over the part of `container` that shows while it fits there, and
else in the window, and follows the container while it is open; its backdrop covers the window.
`openShellDialog` opens the same dialog of guide §8 with a body of the host's own. Both are the
host's to `close()` in its teardown.

## The conformance kit

Every modeler but the board runs the kit in its own Playwright suite against its real webview or
page. The board's e2e projects run specs of its own instead, a deviation with an end
([its guide][board-deviations]):
the kit's cases address a diagram-js canvas, and the board's is React Flow. The kit checks the
geometry of every island (±1px), that without a stored state the legend starts closed at 390 ×
844, 441 × 900 and 1280 × 900, ARIA and the keyboard models, that every chrome key acts exactly once
and never reaches VS Code, that the canvas's own keys (Cmd/Ctrl+A) stay on the canvas, that a
pointer click on the zoom panel, a palette tool, a File or Model menu action without a dialog or,
in the web app, Share hands the focus to the canvas while Enter and Space leave it on the zoom
button or on Share and Enter on that menu entry returns it to the menu trigger, that nothing is
ever half-dark (the painted canvas surround and the palette's colours included, on every document
the harness lists), that Enter on a creating palette entry adds one selected element and a drag of
it with the mouse adds one under the drop point, both into the document, that an empty
document opens at 100 % (or fitted to a plot that always counts) with the empty-file hint in the
middle of the free rectangle, which the first element takes away and deleting the last brings back
(in the web app also after File > New diagram on a document; a harness with `emptyHint: "none"`
expects no hint, one with `firstElement: "slot"` only a first element inside the free rectangle),
that the shell's zoom, fit and
refit never commit an open label editor
(contract L5) and leave it open with the typed text (L5 recommends it, the kit requires it), that an
invalid file locks the canvas, that nothing moves under reduced motion (also VS Code's) and an
explicit fit jumps, that under forced colours the islands, the dropdown and the modeler's dialogs
keep their border and the pressed tool, the focus and the status box their marks, that what stays on
the canvas (a toolbar, a prompt, the label editor) lies under the palette, that the shell's shortcuts
dialog, opened through the harness's `shortcutsDialog` hook with the modeler's own groups, is the
modal dialog of guide §8 in normal and high contrast and under forced colours, starts its View
group with the chrome's keys as their tooltips show them, keeps the focus and hands it back to the
menu trigger, that the IDE host's
production bundle runs under the webview CSP without a violation, an error or a missing font, and
that `destroy()` leaves nothing behind. Five more cases cover the web column (`webChrome`,
`emptyState`, `toasts`, `problemsList`, `dropZone`); in the IDE and embedded hosts they assert that
none of it shows. Every `aria-keyshortcuts` the kit reads must name keys, not characters: a `?` chip
is `Shift+/ Shift+ß`, the keys of US and German, and no shortcut chip may show a character that
needs AltGr or ⌥, sits on a dead key or is missing in one of them, such as `@` (guide §5.6, design
system 1.21.0).

For the `ide` host the suite serves a test page that puts a stand-in for VS Code around the
modeler's webview code: VS Code's default webview styles, `<html>` as `renderWebviewHtml` writes it,
the host page's theme classes, `acquireVsCodeApi()` and the real theme bridge. Serve
`e2e/webview/` as the root of a Vite server, so the page is `/webview-test.html`:

```ts
// e2e/webview/webview-test.ts, the entry of e2e/webview/webview-test.html
import { VsCodeWebviewTestPage } from "@miragon/modeler-shell/testing/vscode-stub";

// the stub before the webview, which calls acquireVsCodeApi() and mounts the shell; then the
// webview's parts on window for the tests (the shipped bundle publishes nothing there), and
// `init` with the document `?document=` names, as the extension would post it
await new VsCodeWebviewTestPage({
  documents: { example: EXAMPLE_BOARD, empty: EMPTY_BOARD, blank: "" },
  themes: ["light"],
  editor: { options: BOARD_EDITOR_OPTIONS, path: "/checkout.storm" }, // for ?host
  loadWebview: async () => (await import("event-storming-modeler/webview")).webview,
}).start();
```

The webview module exports `{ shell, modeler, connection, ready }`, `ready` resolved once its first
`init` import settled; the test page sets `window.webviewReady` then. `VsCodeWebviewPage` of
`./testing` opens the page with the search it reads; the suite declares the window globals' types
for its own modeler in a `.d.ts`.

```ts
// e2e/shell-conformance.spec.ts
import { test } from "@playwright/test";
import {
  LabelEditor,
  ShortcutsDialog,
  VsCodeWebviewPage,
  registerShellConformance,
} from "@miragon/modeler-shell/testing";

test.describe("shell conformance", () => {
  test.describe.configure({ timeout: 60_000 }); // geometry measures three sizes
  registerShellConformance(
    {
      host: "ide",
      themes: ["light"],
      absent: ["inspector"], // islands this modeler does not have: never visible, never skipped
      csp: { open: (page, context) => shippedWebview.open(page, context) }, // the production bundle under the webview CSP, see below
      documents: ["empty", "blank"], // the empty file and one of zero bytes (emptyFile, appearance)
      open: (page, context) => new VsCodeWebviewPage(page).openFor(context),
      // the webview's own teardown path: connection, diagram (with the modeler's dialogs), shell
      destroy: (page) => new VsCodeWebviewPage(page).destroy(),
      // what the host would save or send: a commit, a created or dropped element changes it
      documentState: (page) => page.evaluate(() => window.modeler.exportText()),
      // like a user: a double-click on a shape, then typing; a new text on every call
      labelEditor: new LabelEditor({ editor: "textarea.board-label-editor" }),
      // the Help entry's groups, built for the page's platform and language
      shortcutsDialog: new ShortcutsDialog({
        shellAt: "shell",
        groups: (chrome) => boardShortcuts(chrome),
      }),
      show: {
        async legend(page) {
          await page.evaluate(() => window.shell.legend?.setOpen(true));
        },
        problems: (page) => new VsCodeWebviewPage(page).showProblems(2, 1),
        status: (page) => new VsCodeWebviewPage(page).showInvalidFileStatus("board"),
        // the way the host makes the file invalid: a document update the parser rejects
        invalid: (page) =>
          new VsCodeWebviewPage(page).postFromHost({ type: "update", text: INVALID_BOARD }),
      },
    },
    test,
    {
      onSkip(caseName, skips) {
        // with `absent` listing what the modeler lacks, every remaining skip is a gap of this suite
        throw new Error(
          `${caseName}: ${skips.map(({ hook, reason }) => `${hook}: ${reason}`).join("; ")}`,
        );
      },
    },
  );
});
```

Besides the islands, `absent` takes `"drop"`, `"problemSelection"`, `"labelEditor"` and
`"canvasMenuAction"`. List `"canvasMenuAction"` for a menu without a File or Model action that opens
no dialog, as in a VS Code webview whose Model group holds only toggles and dialogs: `focusHandBack`
would otherwise skip with `hook: "open"`, and the `onSkip` above throws on that.

A web app's harness opens its page and adds the web column's hooks and the files to drop. The kit
emulates the system's colour scheme and contrast (`page.emulateMedia`) before every `open`, so the
page loads without a stored mode choice:

```ts
// e2e/shell-conformance.spec.ts of a web app
registerShellConformance(
  {
    host: "web",
    themes: ["light"],
    absent: ["inspector", "invalid"],
    documents: ["empty"], // the empty diagram after "New diagram" (emptyFile, appearance)
    async open(page, { size, document: documentKey }) {
      await page.setViewportSize(size);
      if (documentKey === "empty") {
        // a fresh visit's start screen, then its "New diagram"
        await page.goto("about:blank");
        await page.goto("/");
        await page.getByRole("button", { name: "New diagram" }).click();
        await page.locator('[data-chrome="empty-state"]').waitFor({ state: "hidden" });
        return;
      }
      await page.goto("/?example");
      await page.waitForFunction(() => window.appReady === true);
    },
    async destroy(page) {
      await page.evaluate(() => window.app.destroy());
    },
    show: {
      async legend(page) {
        /* … */
      },
      async problems(page) {
        /* setProblems with items, so the list has rows */
      },
      async status(page) {
        /* … */
      },
      async emptyState(page) {
        /* the start screen of a fresh visit */
      },
      async toast(page, toast) {
        await page.evaluate(
          ({ status, text, actionLabel }) =>
            window.app.shell.toast({
              status,
              text,
              ...(actionLabel ? { action: { label: actionLabel, onSelect() {} } } : {}),
            }),
          toast,
        );
      },
    },
    drop: {
      accepted: { name: "board.json", type: "application/json", text: EXAMPLE_JSON },
      rejected: { name: "notes.md", type: "", text: "# Notes" },
    },
    shortcutsDialog: {
      async show(page) {
        /* window.app.shell.showShortcutsDialog(the Help entry's groups, with its File keys) */
      },
    },
  },
  test,
  { onSkip: failOnSkips },
);
```

The harness opens the modeler with the appearance the kit requests, the way its host would; for the
`embedded` host the kit puts the foreign page itself in that mode. Each `open` loads a new document,
as on a first visit: `legendStart` fails an `open` that changes only the URL fragment, because the
page keeps the legend's earlier start state (go to `about:blank` first). A stored legend state is
outside the kit, because `open` has no way to pass one: the legend starts closed unless the host
passes its stored `legend.open`, which the shell's unit tests cover. A skip names the harness field
it misses (`{ hook: "legend", reason }`; `hook: "labelEditor"` without a `labelEditor`, or `absent:
["labelEditor"]` for a notation without labels on the canvas; `hook: "documentState"` without a
`documentState`; `hook: "shortcutsDialog"` without a
`shortcutsDialog`, which no `absent` excuses; `hook: "destroy"` without a `destroy`;
`hook: "documents"` when `documents` lacks `"empty"`, or in the IDE host `"blank"`; `hook: "open"`
when the opened document lacks what a case needs, such as a shape for `readOnly`); without `onSkip`
the kit warns on the console. What each case asserts, and what the kit installs in the page, is
listed in [API.md][api].

`reducedMotion` and `forcedColors` (added after 0.5.0) emulate `prefers-reduced-motion` and
`forced-colors` through `page.emulateMedia` in every host and turn the emulation off again, even
when they fail; a page without `emulateMedia` skips them with `hook: "open"` (in the IDE host
`reducedMotion` still checks VS Code's reduce motion, the body class it sets on the host page).
`overlayLayers` (also added after 0.5.0) selects one shape or connection a pointer reaches per kind
of context pad, a connection among them where the document has one, and clicks each entry of those
pads once for shapes and once for connections, except one whose `data-action` names a delete or a
removal, so what the entries open (popup menus, colour pickers, prompts) is checked as well. When an
earlier entry closed the pad or took the element away, it opens the pad again or uses another
element with the same pad; an entry no element shows any more fails the case instead of going
unchecked. An overlay above the palette must close when the view zooms and stay closed past
diagram-js's late `canvas.viewbox.changed`. None of the three needs a new harness field.

`registerShellConformance` declares every test inside the kit, so a runner reports them at the kit's
source (the package ships `src/` without its tests, so the location resolves). For test locations in
the suite's own spec file, register the cases there:

```ts
import { shellConformanceCases } from "@miragon/modeler-shell/testing";

for (const conformanceCase of shellConformanceCases()) {
  test(`shell conformance: ${conformanceCase.name}`, async ({ page }) => {
    const outcome = await conformanceCase.run(page, harness);
    if (outcome?.skipped) failOnSkips(conformanceCase.name, outcome.skipped);
  });
}
```

The test page runs the webview from source without a CSP, so the kit's `csp` case (0.6) opens the
bundle the extension ships. `openWebviewBundle` of `@miragon/modeler-shell/testing/webview-bundle`
serves it on `https://webview.test` the way VS Code loads it: `renderWebviewHtml`'s document and
CSP, and ahead of the policy, where VS Code writes its own API script, VS Code's default styles and
the VS Code stub, which records every `securitypolicyviolation`, error and failed load from the
first stylesheet on. The harness builds the bundle and hands it its document:

```ts
// e2e/tests/vscode/support/webview.ts
import { ShippedWebview } from "@miragon/modeler-shell/testing/webview-bundle";

// one per worker: the first open builds the bundle as the packaged extension ships it
export const shippedWebview = new ShippedWebview({
  app: APPS_VSCODE, // its build lands in dist: webview.js, webview.css, fonts/
  build: ["esbuild.config.mjs", "--production"],
  title: "Event Storming Board", // what the extension passes renderWebviewHtml
  themes: ["light"],
  text: EXAMPLE_BOARD, // handed over through init once the webview posted ready
});
```

`ShippedWebview` wraps `openWebviewBundle`, which serves any `dist` that way; `ShippedOrcaEditor` of
`./testing/orca-editor-bundle` does the same for an Orca plugin.

The case then walks what renders late (a tooltip, a shape's context pad and label editor, every
enabled menu entry that is not destructive, zoom and Fit) and fails on any violation, uncaught
error, unhandled rejection, failed load or `console.error`, on a policy other than
`renderWebviewHtml`'s, on a Geist font that loads no face, comes from a `data:` URL or has a subset
without `unicode-range`, and on any font face whose file failed to load. A palette or menu the walk
cannot reach, or a menu without an entry it activated, fails it too. Pass `openWebviewBundle` the
`body`, `styles` and `inlineStyles` the extension passes `renderWebviewHtml`, so the page runs under
the policy the extension ships.

## Smoke tests in a real VS Code

The kit runs against a stand-in for VS Code. `@miragon/modeler-shell/testing/vscode-electron` starts
the real one, from a plain Vitest or `node:test` file: it downloads VS Code with
`@vscode/test-electron`, starts it through Playwright's Electron support with the modeler's built
extension on a throwaway profile, opens a fixture in the custom editor, checks that the shell's
chrome is there, makes an edit through the canvas, saves with the platform's save key (the tab turns
clean, the file on disk holds still and the modeler's parser accepts it), undoes with the platform's
undo key (the canvas and, saved again, the file return), and switches through VS Code's four default
themes (Default Light Modern, Default Dark Modern, Default High Contrast, Default High Contrast
Light): the webview has to show what the theme bridge resolves for the modeler's `themes`, and every
theme gets a screenshot. Then it checks the zoom and selection keys, the view and the selection
across a redo and an undo, reduced motion, a hidden tab and Developer: Reload Window (below). In CI
a run takes about 25 to 33 seconds once VS Code is downloaded, 17 to 20 of them in these last
steps.

Its two dependencies are optional peers of the shell, so only a modeler that uses the entry installs
them, next to the build of its extension. It needs `@vscode/test-electron` 3.1.0 or later (and so
Node 22): earlier releases look for VS Code's macOS executable under a name current VS Code no
longer has.

```sh
npm i -D --save-exact playwright-core @vscode/test-electron
```

The modeler supplies only its specifics: the extension folder, a fixture, its parser and, where the
default does not fit, the edit. The default edit is Enter on the first creating palette entry, then
Escape. A `node:test` file, run with `node --test` (Node 22.18 or later runs it without a build):

```ts
// apps/vscode/test-smoke/vscode-smoke.test.ts
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { parseDSLWithDiagnostics } from "@miragon/wardley-dsl";
import { formatVsCodeSmoke, runVsCodeSmoke } from "@miragon/modeler-shell/testing/vscode-electron";

test("Wardley Maps in a real VS Code", { timeout: 600_000 }, async () => {
  const result = await runVsCodeSmoke({
    extensionPath: fileURLToPath(new URL("..", import.meta.url)), // after npm run build:vscode
    fixture: { fileName: "tea.wmap", text: await readFile("example/tea.owm", "utf8") },
    parse(text) {
      const { diagnostics } = parseDSLWithDiagnostics(text);
      if (diagnostics.length > 0) throw new Error(diagnostics.map((d) => d.message).join("; "));
    },
    themes: ["light"], // what the extension passes to connectThemeBridge
    name: "wardley",
    screenshotDir: "test-results/vscode-smoke", // wardley-light.png, wardley-dark.png, …
    log: console.log,
  });
  console.log(formatVsCodeSmoke(result)); // VS Code version, timings, every theme
  assert.deepEqual(result.failures, []);
});
```

A modeler with an edit of its own passes `edit`; it gets the VS Code window, the webview document
as a Playwright `FrameLocator` and the platform's keys:

```ts
edit: async ({ webview, page }) => {
  await webview.locator('[data-element-id="cmp_power"]').click(); // a shape no other one covers
  await page.keyboard.press("ArrowRight"); // the modeler's keyboard moves the selection
},
```

Checks of its own that need a real VS Code go into `custom` (0.10), the step after every other one
but closing VS Code, once the fixture showed. It gets the same context and `workspaceDir`, the
folder VS Code opened; `fixture.files` writes more files there, by their path inside it. Nothing
of the driver runs after it, so it may open more editors, as Wardley Maps does to follow a link
from the fixture to a map in a subfolder:

```ts
fixture: {
  fileName: "tea-shop.wmap",
  text: fixtureText,
  files: { "details/payment.wmap": "title Payment\ncomponent Card [0.6, 0.5]\n" },
},
custom: async ({ page, webview, timeoutMs }) => {
  // click the link in the context pad, then wait for the editor of details/payment.wmap
},
```

The result says what happened (`ok`, `failures`, `saved`, `undone`, `themes` with the observed
appearance and the screenshot, `keys`, `history`, `motion`, `hidden` and `reload` when those steps ran, `timings` per step, `custom` among them); `runVsCodeSmoke`
never throws for a failed check, only for options it cannot run with. An extension that fails to
activate in VS Code (a module its bundle cannot load, a throw in `activate`) fails the open step at
once, with VS Code's own error from its extension host log; `keepTemporaryFiles: true` keeps the profile with all of VS Code's logs.
A webview that throws on start (0.6.0), before its menu shows or while it imports the fixture, fails
the open step 3 s after the throw instead of after `timeoutMs`, and every failure of the open step
quotes the webview's uncaught errors and console errors with their stacks, which none of VS Code's
logs holds.
A theme switch VS Code does not pick up is retried within the run (0.4.1): the driver writes the
setting again, then switches through another theme and back, before the theme fails with the theme
requested and the one VS Code shows. A modeler needs no retry of its own for a missed theme switch.
The keys step (0.7, by default since 0.8): with the focus on the canvas it presses every zoom key of
guide §5.8 (the Shift and numpad variants included) and Shift+1, then Cmd/Ctrl+A and C. The readout
has to follow each key, no key the webview handled may reach the webview's `window` (where VS Code
would run its own binding, such as the window zoom), VS Code's window zoom level has to stay as it
was, Cmd/Ctrl+0 must not move VS Code's focus to the side bar, select all has to select more canvas
elements than were selected before and no text, and the copy has to leave the clipboard alone.
The history step (0.8), after the keys: it zooms the canvas away from the fit, selects every
element, redoes the edit (as often as `undoSteps`) and undoes it again, and after each of the two
the view (zoom and translation) and the selection have to be what they were, the element the history
takes away or brings back aside. The document is VS Code's, so the webview imports every text a redo
or an undo brings; this is where a modeler that refits, loses the selection or numbers its elements
anew on every import shows.
A run ends with three workbench steps (0.8). **motion** turns `workbench.reduceMotion` on and off in
the settings file: the webview's `<body>` has to follow (VS Code's `vscode-reduce-motion`), the
shell's mirror on `<html>` too, and Shift+1 has to jump under reduced motion. **hidden** zooms the
canvas away from the fit, selects every element, opens an untitled text file in front of the
modeler's editor, presses Shift+1 there and switches the theme; the hidden webview must not see the
key, and once the untitled editor closes the webview has to be the same document with the same
canvas, view and selection, under the new theme. **reload** turns reduced motion on, redoes and
saves the edit, zooms away from the fit and toggles the legend through its menu entry where there is
one, then runs Developer: Reload Window: the new webview has to start under reduced motion and show
the saved edit, still saved, the stored view (not a fit), the legend as it was and the workbench's
theme. An unsaved change cannot be checked there: VS Code keeps no backups for an extension
development host, which every smoke run is. The reload needs the undo step to have brought the
canvas back and the modeler's editor in front again after the hidden step, else the log says it was
skipped.
The keys, the history and the workbench steps started opt-in and run by default since 0.8. A
modeler that cannot take one passes `keys: false`, `history: false` or `workbench: false` (a
modeler without a zoom panel cannot take the keys step); a local run skips one without a change to
the test with `VSCODE_SMOKE_SKIP` in the test's environment, which names the steps by those three
names, separated by commas or spaces (`VSCODE_SMOKE_SKIP=workbench`). The option wins over the
variable, and an unknown name there throws. New steps start opt-in and become the default once every
modeler passes them in CI.
Keep the smoke test out of the unit tests' project: it needs a display and the built extension. Add
the screenshot directory to `.gitignore`.

**Where VS Code goes.** The driver keeps the download in the OS's cache directory, as Playwright
keeps its browsers: `~/Library/Caches/miragon-modeler-shell/vscode-test` on macOS,
`$XDG_CACHE_HOME/miragon-modeler-shell/vscode-test` (by default under `~/.cache`) on Linux and
`%LOCALAPPDATA%\miragon-modeler-shell\vscode-test` on Windows. Every modeler on the machine shares
it, `npm ci` does not delete it, and since it is outside the repository neither Git nor `oxlint`
walks the unpacked VS Code. Since 0.3.3 runs may use it at the same time, in one modeler or in
several, as long as every one of them uses modeler-shell 0.3.3 or later: a run unpacks a VS Code
version the cache does not have yet into a folder of its own inside the cache and then moves it in
with one rename, so no run deletes or overwrites the VS Code another one starts. When two runs
download the same version at once, the first one done puts it into the cache and the other one uses
that copy. A modeler still on 0.3.2 or older deletes and unpacks in the cache in place, as
`@vscode/test-electron` does, so while it downloads a version it can break a run of another modeler
and be broken by one, until it upgrades. A cache on a file system that refuses symbolic links (FAT,
for one) loses this protection once it holds an install: a run then uses it directly, as before
0.3.3, and says so in its log. A `cachePath` inside the repository (`.vscode-test`, the default of
`@vscode/test-electron` itself) needs an entry in `.gitignore`: a linter that walked the downloaded VS Code would fail with
hundreds of errors and block every commit behind a lint hook.

**macOS, locally.** Give the file a script of its own,
`"test:vscode-smoke": "node --test apps/vscode/test-smoke/vscode-smoke.test.ts"`, build the extension
and run it; a VS Code window opens for about half a minute and takes the focus (Electron has no
headless mode on macOS; [in Docker](#in-docker-without-a-window) no window opens). The first run
downloads VS Code, about 320 to 360 MB depending on the platform (1.143.0: 324 MB for macOS on Apple
silicon, 351 MB for Linux x64) and about 0.9 GB unpacked per version, 25 to 45 s on a fast
connection; later runs reuse it. The driver dispatches keys by key code, so the run behaves the same
on a QWERTZ or any other keyboard layout.

```sh
npm run build && npm run build:vscode
npm run test:vscode-smoke
```

**Linux, in CI.** VS Code needs an X server: run the script under `xvfb-run -a` (without one,
Playwright reports "Unable to open X display"). GitHub's Ubuntu runners have the libraries VS Code
needs, as `@vscode/test-electron`'s own CI recipe relies on; the suite's CI runs the driver on a
pinned `ubuntu-24.04` for every modeler whose extension a pull request can change (a change to the
shell reaches all eight), on the newest stable VS Code and on the oldest that `engines.vscode`
accepts. A job of your own, for example on demand and on pull requests with a label:

```yaml
vscode-smoke:
  if: github.event_name == 'workflow_dispatch' || contains(github.event.pull_request.labels.*.name, 'vscode-smoke')
  runs-on: ubuntu-latest
  steps:
    - uses: actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1 # v7.0.1
    - uses: ./.github/actions/setup # setup-node and npm ci
    - run: npm run build && npm run build:vscode
    - run: xvfb-run -a npm run test:vscode-smoke
    - if: always()
      uses: actions/upload-artifact@cf430e030ddbb5b0abf93d22962f4752f3646cd9 # v7.0.2
      with:
        name: vscode-smoke
        path: test-results/vscode-smoke/
        retention-days: 7
```

What each step checks, the result's fields and the settings and command line VS Code starts with
are in [API.md][api], `./testing/vscode-electron`; why the driver works the way it does (frames,
keys, theme switch, save, Docker) is in the [implementation notes][notes].

### In Docker, without a window

On macOS every run starts a VS Code window in the foreground, and several runs in a row keep taking
the focus from whoever works on the machine. `modeler-shell-vscode-docker`, the shell's one command,
runs the same test in a Linux container under `xvfb-run -a`, where no window shows. The host needs
Docker and the shell; the container brings everything else. Validated with Docker Desktop on an
Apple silicon Mac before 0.8, with the steps up to the themes; on a Linux host the results get the
host user's ownership, not root's.
Add the script next to the modeler's smoke script:

```json
"test:vscode:docker": "modeler-shell-vscode-docker"
```

```sh
npm run test:vscode:docker                                    # npm run test:vscode in the container
npm run test:vscode:docker -- --script test:vscode-smoke      # another npm script
npm run test:vscode:docker -- --env VSCODE_SMOKE_VERSION=1.96.0 --env VSCODE_SMOKE_KEEP=1
npm run test:vscode:docker -- -- sh -c "npm run build && npm run build:vscode && npm run test:vscode-smoke"
```

What it does:

1. **Image.** Once per Node version and recipe it builds the local image
   `modeler-shell-vscode-smoke:node<version>-<hash>` (about 0.9 GB): the official
   `node:<version>-bookworm-slim` with Xvfb, `xauth`, the libraries Electron needs, fonts, `unzip`
   and `git` (Dockerfile: `vsCodeSmokeDockerfile`, in [API.md][api]). The Node version is the one
   that runs the command (`--node` picks another), the architecture the Docker host's (`linux/arm64`
   on Apple silicon, where VS Code's `linux-arm64` build runs). `--platform linux/amd64` asks for x64
   in an image of its own (its tag ends in `-linux-amd64`), which Docker Desktop emulates on Apple
   silicon; the smoke test itself is not validated there. The hash in the tag builds a new image when
   a shell release changes the recipe; `--rebuild` builds it again.
2. **Repository.** The repository root (the nearest directory upwards with a `package-lock.json`) is
   mounted read-only at `/repo` and copied into the container without `node_modules`, `.git`,
   `.vscode-test` and the results directory. `npm ci` installs there, so the container gets the Linux
   builds of esbuild and the like and the host's `node_modules` stay untouched.
3. **Test.** The script (default `test:vscode`, `--script` for another, everything after `--` as the
   command instead) runs under `xvfb-run -a` in the directory the command was started in, with
   `HUSKY=0` and the variables of `--env`. VS Code's download and npm's cache live in two named
   volumes, `modeler-shell-vscode-cache` (the container's `~/.cache`, where the driver keeps VS Code)
   and `modeler-shell-npm-cache`, shared by every modeler on the machine. A test with a `cachePath`
   of its own inside the repository downloads VS Code on every run in the container (see
   [API.md][api]); the default needs nothing.
4. **Results.** `test-results/vscode-smoke` (`--results` for another directory inside the
   repository) comes back to the host, with VS Code's logs in `vscode-logs/` when the test kept its
   temporary files (`keepTemporaryFiles`). Each run empties `test-results/vscode-smoke` first, as the
   modelers' tests do on a local run. Another results directory is emptied only when the command
   created it (it carries the marker file `.modeler-shell-vscode-docker`); one with files of its own
   is left as it is. The exit code is the test's.

With the image and VS Code cached a run took about 10 s on an Apple silicon Mac before 0.8 (Event
Storming 10.4 s, Wardley Maps 9.3 s, `npm ci` included), the very first run about 75 s (the image
38 s, the VS Code download 22 s); the keys, history and workbench steps, the default since 0.8, add
17 to 20 s in CI. Paths in the test's own output are the container's (`/work/…`). Runs in
parallel share the cache volume, also while one of them downloads a new VS Code version, as long as
every modeler that runs on it uses modeler-shell 0.3.3 or later; one still on 0.3.2 or older can
break the others while it downloads and be broken by them. `docker
volume rm modeler-shell-vscode-cache modeler-shell-npm-cache` starts over (the VS Code volume holds
about 1 GB per version). Without the command, the
same in plain Docker (the image's Dockerfile from `vsCodeSmokeDockerfile`):

```sh
docker build -t vscode-smoke - < Dockerfile
docker run --rm --init --shm-size=1g -v "$PWD:/work" -v modeler-shell-vscode-cache:/root/.cache \
  -w /work vscode-smoke sh -c "npm ci && xvfb-run -a npm run test:vscode"
```

That one writes the Linux `node_modules` into the working copy; the command copies the repository
instead.

## Development

Run from the repository root (`-w packages/shell` for this package only):

```sh
npm run build -w packages/shell         # tsup: ESM + CJS, dist/shell.css; tsc: d.ts
npm run typecheck -w packages/shell     # src, core without the DOM library, demo
npm test -w packages/shell              # Vitest: node (core, boundaries) and happy-dom projects
npx playwright install chromium webkit  # once; webkit for test:browser and the pointer-focus and dialog-centre e2e specs
npm run test:browser -w packages/shell  # Vitest browser mode: ./export in Chromium and WebKit
npm run test:e2e -w packages/shell      # Playwright against demo/
npm run demo -w packages/shell          # the demo page on http://localhost:5181
```

The demo page (`demo/`) is a small diagram-js modeler around the shell. Its query parameters choose
the host (`host=ide|web|embedded`), the modes the modeler declares (`themes=light,dark`), what the
host requests (`theme`, `kontrast=hoch`; embedded: the foreign page's own mode), the `ide` host's
`colorTheme` setting and `reduceMotion`, and the state to start in (`legend=open`, `inspector`,
`problems=2:1`, `status=danger`, `invalid`, `empty`, which opens at 100 %), and `plot`: content
bounds that always hold a fixed plot, as Wardley's do, so an empty diagram opens fitted to it. In
the `ide` host it runs inside the stub of `./testing/vscode-stub`, and keeps view and legend state
through `acquireVsCodeApi()`. Its context pad has a Note entry, whose prompt covers the palette
until a pan or zoom closes it, and its Help group opens a modal "Keyboard shortcuts…" dialog with a
table per group, so the kit's `overlayLayers` and `forcedColors` cases meet both. The e2e suite's
global setup also builds it as a production webview bundle (`e2e/demo-webview.ts`, esbuild into
`test-results/demo-webview`) for the kit's `csp` case; that page takes its parameters from
`<div id="app" data-search="…">`.

The web demo (`/web.html`) is the same modeler as a Miragon web app passes it to `mountShell`: the
whole web column, the head markup of `webHeadMarkup` through the Vite config, and `window.__webDemo`
for the harness. Its query parameters: `themes=light,dark`, `empty` (the start screen of a fresh
visit, whose "New diagram" leaves the empty-file hint), `legend` (`legend=open`), `inspector`,
`problems` (the pill with its list) and `invalid`.

The host page (`/host.html`) is a foreign page that mounts no shell: the modeler's container is a
box at a place of the page's choosing, and `window.__hostDemo` opens the shell's dialog in it with
`openShellDialog` alone, for the e2e suite to move the box, the window and the page around it.

The e2e suite runs the conformance kit for the `ide`, `web` and `embedded` hosts with a light-only
and a dark-capable modeler, switches VS Code themes and the `colorTheme` setting at runtime, checks
VS Code's reduce motion, the chrome's typography against VS Code's default styles and a hostile
foreign page, the canvas slot's paint and focus ring, the web chrome's colours, radii and states
(primary action, legal line, toasts, drop zone, empty state, high contrast and forced colours),
the web demo's own handlers and the demo's production bundle under the webview CSP, and proves with
saboteurs that every case of the kit fails when its rule is broken. Its projects are `chromium` and
`webkit`, which runs only `pointer-focus.spec.ts` and `dialog-centre.spec.ts`: where the focus goes
after a click on the start screen, a toast, the empty-file hint, Share or the legend under the click
model of WebKit and Firefox on macOS, which give a clicked button no focus, and where the dialog
sits on a host page, which rests on the top layer, container units and `translate` that each engine
implements itself.

| Directory                               | Module                                                                                                              |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| `src/core`                              | DOM-free: fit math, keymap, zoom readout, appearance, sizes, texts                                                  |
| `src/dom`                               | `mountShell`: menu, zoom panel, tooltip, pill, status, slots, keys; the dialogs (0.7)                               |
| `src/dom/web`, `src/core/web-chrome`    | web column: primary action, legal line, File and Appearance groups, empty state, drop zone                          |
| `src/dom/feedback`, `src/core/feedback` | toasts, problems popover, the web app's mode                                                                        |
| `src/diagram-js`                        | `shellModule`, viewport, `connectDiagramJs`, palette skin                                                           |
| `src/export`                            | PNG and SVG export with the Geist font                                                                              |
| `src/ide`                               | the editor an IDE host mounts, on `diagram-js`                                                                      |
| `src/vscode`                            | extension side (HTML, theme bridge) and webview side                                                                |
| `src/orca`                              | the Orca webview, on the VS Code webview side                                                                       |
| `src/testing`                           | the conformance kit, the stubs and test pages, the bundle helpers, the smoke driver; `playwright/` the page objects |
| `src/*.ts`, `src/shell.css`             | the entry points                                                                                                    |
| `test/`                                 | the entries' tests, token drift, the unit tests' helpers                                                            |
| `demo/`, `e2e/`                         | the demo modeler and the e2e suite                                                                                  |
| `fixtures/tokens`                       | the token files, vendored unchanged for the tests and the demo                                                      |

A module imports another one only through its `index.ts` (`src/vscode` and `src/orca` through the index of each side), and dependencies point inward: `core` → `dom` → `diagram-js` → `ide` → the hosts, `export` on `core` alone, `testing` last. `src/core` imports nothing outside itself and compiles without the DOM library; the extension side of `src/vscode` runs in Node and takes nothing with a page. `.dependency-cruiser.cjs` holds these rules (`npm run depcruise`, part of `lint`), and `test/shell-boundaries.test.ts` at the root checks that each rule still rejects an import it forbids. `test/shell-package-boundaries.test.ts` at the root enforces the
zero runtime dependencies (the smoke driver's two peers optional, mirrored by exact
devDependencies, loaded lazily and by nothing else; the page objects in `src/testing/playwright`
take `playwright-core`'s types only), the exact devDependency pins, the token-only
stylesheets and the published files (`dist`, `src` without its tests, `API.md` and the notices).

Every function has an owner (C11 of the [architecture rules](https://github.com/Miragon/modeler-suite/blob/main/docs/architecture/rules.md)): what was a free function is a method of the class that does the work, and only the entries' functions stand free and delegate. `encapsulation/no-static-only-class` finds no class, private static members counted: a helper is an instance on what its methods share. The chrome's parts are instances that hold their elements and state (`ShellStatusBox`, `ShellLegend`, `ShellZoomPanel`, `WebPrimaryAction`, `ShellMenu` with its `MenuItems`, `ShellTooltip`, `ShellToaster`, `ShellProblemsPopover`, `WebDropZone`, `WebEmptyState`, …; `OwnedDialog` and `DialogCentre` are instances on their dialog), `ElementFactory` builds their elements in one document, `ElementBox` places one in the root, `Activation` tells a pointer's click from the keyboard's, and behind `mountShell` a `ShellMount` wires `ShellParts` (the parts in the order of guide §5.14), `ShellLayout` (the rows and the fit insets), `PaletteSlot`, `ReadOnlyLock` and `PartHandles` together. `mountIdeEditor` builds an `IdeEditor`, `registerModelerEditor` a `DocumentEditor` per open editor, the web app keeps its problems in `WebProblems`, and the PNG export reads its SVG through `SvgDocument`. In the kit the probes are classes such as `ShellProbes`, `PageProbes` and `WebviewProbes`, whose methods stay public and static so Playwright still serializes each on its own (the one reasoned exception to `encapsulation/no-static-only-class`); a judgement is a class over the facts it judges (`MenuState`, `TabSequence`, `AppearanceCheck`, `PaletteDrag`, `ToastCheck`, `PopoverState`, `DropState`, `ShortcutsDialogCheck`, `BoxComparison`, …), the cases read the page through instances on the page and the shell root (`ShellCasePage`, `ColorCasePage`, `WebCasePage`, `ToastCasePage`), a case with steps is a class of its own (`KeysCase` with its `KeysWalk`, `LabelEditorCase`, `ShortcutsDialogCase`, …) and ends in a `CaseOutcome`, the VS Code driver runs a `SmokeSession` on a `Workbench` whose `WorkbenchSessions` give each step's check (`KeysCheck`, `HistoryCheck`, `HiddenCheck`, `MotionCheck`, `ReloadCheck`, one run on one session each) its reads, the Orca driver an `OrcaSmoke` on an `OrcaCli` and an `OrcaProcess`, and a `Poll` waits.

Every test is named after its file (T1): `foo.test.ts` or `foo.browser.test.ts` tests a `foo.ts` of `src`, one of each per name, so no two files of `src` that have a test share a name. A test that grew from several files keeps each former file's hooks, module mocks and stylesheets in a `describe` of its own (`app.test.ts`, `menu.test.ts`, `cache.test.ts` with a `vi.doMock`, `png.test.ts` and `palette-skin.browser.test.ts` with their stylesheets); the entries' cases are in `test/index.test.ts`, `test/core.test.ts` and `test/testing-vscode-electron.test.ts`.

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

MIT. The inlined Lucide icons are ISC (© Lucide Icons and Contributors), and `check`, `circle-x`,
`maximize`, `minus`, `plus`, `triangle-alert` and `x` derive from Feather, MIT (© Cole Bemis), as
Lucide's LICENSE lists them; see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). `dist` keeps that
notice as a legal comment in the chunk with the icons, but a bundler's `legalComments` setting may
drop it: a VSIX or a web bundle that contains the shell carries the Lucide and Feather notices of
THIRD_PARTY_NOTICES.md itself. Vite 8 (Rolldown with the Oxc minifier) drops legal comments by
default; `build.rolldownOptions.output.comments.legal: true` keeps the notice in the bundle.

[guide]: https://github.com/Miragon/corporate-identity/blob/main/plugins/miragon-brand/skills/modeler-tool-design/assets/modeler-design-system.md
[notes]: https://github.com/Miragon/modeler-suite/blob/main/docs/shell/implementation-notes.md
[api]: https://github.com/Miragon/modeler-suite/blob/main/packages/shell/API.md
[board-deviations]: https://github.com/Miragon/modeler-suite/blob/main/modelers/board/docs/ide-editor.md#three-deviations-under-the-shell-each-with-an-end

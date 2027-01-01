# @miragon/domain-storytelling-renderer

The canvas of the [Domain Storytelling Modeler](../../README.md): Miragon's
[egon-core](https://github.com/Miragon/egon-core), wrapped for
[`@miragon/modeler-api`](../../../../packages/api/README.md) and the shell. Private to the suite:
its web app and VS Code extension bundle it from source; it is not published to npm. GPL-3.0-or-later,
like egon-core and the whole modeler folder.

```ts
import { createCollaborativeModeler } from "@miragon/domain-storytelling-renderer";
import "@miragon/domain-storytelling-renderer/style.css";

const modeler = createCollaborativeModeler();
modeler.attachTo(document.getElementById("canvas")!);
await modeler.importText(egnText);
modeler.onContentChanged(() => save(modeler.exportText()));
```

- `createCollaborativeModeler` and `createCollaborativeViewer` wrap egon-core's own; `diagram.get`
  reaches the live editor session, and the host's zoom and fit keep an open label editor open.
- `setReadOnly` and `isReadOnly` are egon-core's read-only lock; the palette adds the Hand entry
  and shows the tools first, with the titles and keys the shell's palette shows.
- Labels are in Geist, also in the exports. The host loads the font; the story is drawn again once
  it is there.
- The arrow keys move the selection, with Shift in larger steps; an activity moves only with its ends.
- The context pad stays inside `freeArea`, the part of the canvas the host's chrome leaves free, and
  scrolls in a story with many icons.
- `storyProperties()` reads the story's title, description and scope, and
  `showStoryProperties({ container, openDialog })` opens the dialog that changes them, as one undo
  step, on the host's own dialog (the shell's `openShellDialog`).
- `showStoryIcons({ container, openDialog })` opens "Icons…" the same way: the story's actors and
  work objects, a catalogue to search and the user's own SVG files. Its Apply is one content change and no undo step, as egon-core keeps no icon edit in its history:
  a host with an undo of its own reads `onContentChanged`, not the command stack.
- `replay.start(chrome)` tells the story sentence by sentence, with a bar, keys and a view that
  follows; `chrome` is the shell's handle, whose free area and toasts the bar keeps clear of. Only
  what the replay shows can be selected. `replay.isPossible()` is false for a story without a
  numbered activity, and every change and import ends a replay. It changes no document and no
  export. Start and end it here, not through `extensions`, which the bar does not hear.
- `diagramMenu` and `diagramShortcuts` give the apps the Model, Export and Help groups and the
  shortcut rows; `mergeDomainStoryText` is egon-core's text merge.
- `./style.css` brings the vendored tokens, egon-core's sheet, the suite's look for the
  context pad, the popups, the dialogs, the replay's bar and the dot grid, and the mapping onto the `--cd-ui-*` roles; the canvas draws light, exports stay light.

Architecture and tests: [`AGENTS.md`](../../AGENTS.md).

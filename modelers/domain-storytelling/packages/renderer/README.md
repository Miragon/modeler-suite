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
  and the titles and keys the shell's palette shows.
- `diagramMenu` and `diagramShortcuts` give the apps the Export and Help groups and the shortcut
  rows; `mergeDomainStoryText` is egon-core's text merge.
- `./style.css` brings the vendored tokens, egon-core's sheet, the Hand entry's glyph and the
  mapping onto the `--cd-ui-*` roles; the canvas draws light, exports stay light.

Architecture and tests: [`CLAUDE.md`](../../CLAUDE.md).

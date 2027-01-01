# @miragon/modeler-diagram-js

What every Miragon modeler on [diagram-js](https://github.com/bpmn-io/diagram-js) shares: the edit lock of an invalid file, the one property command, the palette as an accessible toolbar with its tooltip, the key scope of the canvas and the plumbing of the [collaborative-modeler contract](../api/README.md). A renderer builds on it; the apps mount the shell, never the renderer.

## Install

```sh
npm install @miragon/modeler-diagram-js diagram-js didi
```

`diagram-js` (15.28 or later) and `didi` (11 or 12) are peers: the kit runs on the host's own copy, so the injector and `instanceof` stay one.

## What it holds

| Export                                                                             | What it does                                                                                                                                                                                                         |
| ---------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `EditLock`                                                                         | The canvas lock of guide §13.5: vetoes the edit rules a modeler names, shows its marks after `delayMs`, ends what runs when it comes, and takes further reasons (`setLock`). A modeler extends it with its settings. |
| `PropertyCommands`                                                                 | The one undoable writer of an element's properties. A modeling class keeps it private and offers one method per intent.                                                                                              |
| `PaletteToolbar`, `PaletteTooltip`, `hoverTooltipTeardownModule`, `CanvasFreeArea` | The palette for a host without the shell: a toolbar with one tab stop, its tooltip of guide §5.6, and where Enter or Space on an entry places the new element (`isKeyboardClick`).                                   |
| `ContextPadPlacement`                                                              | Keeps diagram-js's context pad inside the free area the host names: it flips left of its element at the right edge and moves up at the bottom.                                                                       |
| `targetsCanvas`, `isUnhandledKey`, `isKeyOnHiddenTarget`, …                        | Whether a key is the canvas's, a host's or an input method's.                                                                                                                                                        |
| `ShortcutKeys` and the shortcut types                                              | The key chips of the "Keyboard shortcuts…" dialog on macOS and elsewhere, and its View group; also from `./shortcuts`, which loads without diagram-js.                                                               |
| `SelectionListeners`, `ViewboxState`, `appearanceSurface`, …                       | The parts of a contract adapter that are the same in every renderer.                                                                                                                                                 |
| `IdSequence`, `LazyCanvasContext`, `randomIdSuffix`, `Colour`                      | Ids for widgets and elements, a canvas made on first use, and the WCAG contrast of text on a fill, from hex, any CSS colour or channels.                                                                             |
| `ShortcutsDialogKey`                                                               | A key and its page: whether the key opens the "Keyboard shortcuts…" dialog, the plain key outside a text field with no other dialog shown.                                                                           |
| `CaughtError`                                                                      | What a contract call rejects with for something it caught: an `Error`, whatever was thrown.                                                                                                                          |
| `MarkupWriter`                                                                     | Escaped markup for the slots diagram-js and the hosts fill with `innerHTML`, its numbers rounded if asked.                                                                                                           |
| `LucideSvg`                                                                        | A Lucide icon as inline SVG in `currentColor` at one size: `LucideSvg.CHROME`, `LucideSvg.PALETTE_TOOL` or one of its own.                                                                                           |
| `CssLength`                                                                        | A viewer's `width` or `height` option as CSS.                                                                                                                                                                        |
| `TextWidth`                                                                        | The width of a text as a canvas measures it, with an estimate where there is none.                                                                                                                                   |
| `ChromeElement`                                                                    | An HTML element of the chrome with its classes and text.                                                                                                                                                             |
| `EditableCaret`                                                                    | The caret at the end of a `contenteditable` label field.                                                                                                                                                             |

## A modeler's lock

```ts
import { EditLock } from "@miragon/modeler-diagram-js";

export class StormLock extends EditLock {
  static override $inject = ["eventBus", "injector"];

  constructor(eventBus: EventBus, injector: Injector) {
    super(eventBus, injector, {
      changedEvent: "eventStorming.readOnly.changed",
      editRules: ["shape.move", "shape.create", "elements.delete"],
    });
  }
}
```

## Rules

The kit takes only types from `@miragon/modeler-api`, imports only its peers and knows neither the shell nor a modeler ([architecture rules](../../docs/architecture/rules.md), S5). Its folders stand in layers: `support`, `shortcuts` and `contract` ← `keys`, `edit-lock`, `property-command` and `context-pad` ← `palette`.

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

MIT

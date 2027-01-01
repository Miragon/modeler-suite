---
description: "@miragon/modeler-diagram-js: what every Miragon modeler on diagram-js shares, from the edit lock to the accessible palette."
---

# diagram-js kit

`@miragon/modeler-diagram-js` holds what the seven diagram-js modelers of the suite would otherwise build seven times: the lock of an invalid file, the one property command, the palette as an accessible toolbar with its tooltip, the key scope of the canvas and the plumbing of the [contract](./api.md). A renderer builds on it; only the apps mount the [shell](./shell.md).

```sh
npm i --save-exact @miragon/modeler-diagram-js
```

`diagram-js` and `didi` are peers, so the kit runs on the renderer's own copy.

| Part                                      | What a modeler gets                                                                                  |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `EditLock`                                | the read-only lock of guide §13.5 with its delayed marks; a modeler names its rules in a subclass    |
| `PropertyCommands`                        | one undoable writer of element properties, kept private behind one method per intent                 |
| `PaletteToolbar`, `PaletteTooltip`        | the palette as a toolbar with one tab stop and the tooltip of guide §5.6, for a host without a shell |
| `ContextPadPlacement`                     | the context pad inside what the host's chrome leaves free                                            |
| `targetsCanvas`, `isKeyOnHiddenTarget`, … | whether a key belongs to the canvas, the host or an input method                                     |
| `ShortcutKeys`                            | the key chips of the "Keyboard shortcuts…" dialog on every platform                                  |
| `SelectionListeners`, `ViewboxState`, …   | the parts of a contract adapter that are the same in every renderer                                  |

The kit knows no notation and never the shell. Gestures, keyboards, label editors and copy and paste stay with each modeler, where their designs differ. The exports and an example are in the [package README](https://github.com/Miragon/modeler-suite/tree/main/packages/diagram-js#readme).

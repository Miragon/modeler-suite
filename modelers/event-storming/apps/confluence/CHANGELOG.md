# Changelog

## [0.2.2](https://github.com/Miragon/modeler-suite/compare/event-storming-confluence-v0.2.1...event-storming-confluence-v0.2.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.6.0 to 0.6.1
    * @miragon/event-storming-renderer bumped from 0.12.0 to 0.12.1
    * event-storming-ide-editor bumped from 0.1.1 to 0.1.2

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/event-storming-confluence-v0.2.0...event-storming-confluence-v0.2.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-confluence bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * event-storming-ide-editor bumped from 0.1.0 to 0.1.1

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/event-storming-confluence-v0.1.0...event-storming-confluence-v0.2.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with… methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/event-storming-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * event-storming-ide-editor bumped from 0.0.10 to 0.1.0

## 0.1.0 (2026-12-19)


### Features

* **event-storming:** bring Event Storming to Confluence, with the Forge app Miragon Modelers ([#729](https://github.com/Miragon/modeler-suite/issues/729)) ([18dae97](https://github.com/Miragon/modeler-suite/commit/18dae97e5234928629ac45882c51e43aee9ee94a)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/event-storming-renderer bumped from 0.11.0 to 0.11.1
    * @miragon/modeler-confluence bumped from 0.0.0 to 0.1.0
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * event-storming-ide-editor bumped from 0.0.9 to 0.0.10

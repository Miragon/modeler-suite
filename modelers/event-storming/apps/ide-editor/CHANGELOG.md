# Changelog

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.1.1...event-storming-ide-editor-v0.1.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.6.0 to 0.6.1
    * @miragon/event-storming-renderer bumped from 0.12.0 to 0.12.1

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.1.0...event-storming-ide-editor-v0.1.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.1.0](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.10...event-storming-ide-editor-v0.1.0) (2026-12-22)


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
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0

## [0.0.10](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.9...event-storming-ide-editor-v0.0.10) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.11.0 to 0.11.1
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0

## [0.0.9](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.8...event-storming-ide-editor-v0.0.9) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.0.8](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.7...event-storming-ide-editor-v0.0.8) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.0.7](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.6...event-storming-ide-editor-v0.0.7) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.10.0 to 0.11.0
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0

## [0.0.6](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.5...event-storming-ide-editor-v0.0.6) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.0.5](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.4...event-storming-ide-editor-v0.0.5) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.0.4](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.3...event-storming-ide-editor-v0.0.4) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.0.3](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.2...event-storming-ide-editor-v0.0.3) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.0.2](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.1...event-storming-ide-editor-v0.0.2) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.9.0 to 0.10.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0

## 0.0.1 (2026-11-05)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0

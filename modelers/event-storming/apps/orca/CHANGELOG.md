# Changelog

## [0.5.2](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.5.1...event-storming-orca-v0.5.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.6.0 to 0.6.1
    * event-storming-ide-editor bumped from 0.1.1 to 0.1.2

## [0.5.1](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.5.0...event-storming-orca-v0.5.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * event-storming-ide-editor bumped from 0.1.0 to 0.1.1

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.8...event-storming-orca-v0.5.0) (2026-12-22)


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
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * event-storming-ide-editor bumped from 0.0.10 to 0.1.0

## [0.4.8](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.7...event-storming-orca-v0.4.8) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.11.0 to 0.11.1
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * event-storming-ide-editor bumped from 0.0.9 to 0.0.10

## [0.4.7](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.6...event-storming-orca-v0.4.7) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * event-storming-ide-editor bumped from 0.0.8 to 0.0.9

## [0.4.6](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.5...event-storming-orca-v0.4.6) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * event-storming-ide-editor bumped from 0.0.7 to 0.0.8

## [0.4.5](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.4...event-storming-orca-v0.4.5) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.10.0 to 0.11.0
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * event-storming-ide-editor bumped from 0.0.6 to 0.0.7

## [0.4.4](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.3...event-storming-orca-v0.4.4) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * event-storming-ide-editor bumped from 0.0.5 to 0.0.6

## [0.4.3](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.2...event-storming-orca-v0.4.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * event-storming-ide-editor bumped from 0.0.4 to 0.0.5

## [0.4.2](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.1...event-storming-orca-v0.4.2) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * event-storming-ide-editor bumped from 0.0.3 to 0.0.4

## [0.4.1](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.0...event-storming-orca-v0.4.1) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * event-storming-ide-editor bumped from 0.0.2 to 0.0.3

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.3.0...event-storming-orca-v0.4.0) (2026-11-09)


### ⚠ BREAKING CHANGES

* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580))

### Features

* open each modeler's example from Orca's Try it button and + menu ([#608](https://github.com/Miragon/modeler-suite/issues/608)) ([26aa275](https://github.com/Miragon/modeler-suite/commit/26aa2758376744a1c3d8544ea640bbd823f3f508))
* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580)) ([c4bc3be](https://github.com/Miragon/modeler-suite/commit/c4bc3be7b506381b08047fd0460e1336cf1a5fec)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.9.0 to 0.10.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * event-storming-ide-editor bumped from 0.0.1 to 0.0.2

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.2.0...event-storming-orca-v0.3.0) (2026-11-07)


### Features

* show two features of each modeler on its Orca page ([#589](https://github.com/Miragon/modeler-suite/issues/589)) ([3a6f05b](https://github.com/Miragon/modeler-suite/commit/3a6f05bec6c99253e1fd2814a8d3984a7fe989be)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.1.3...event-storming-orca-v0.2.0) (2026-11-07)


### Features

* **event-storming:** show a cover and screenshots in Orca's plugin directory ([#583](https://github.com/Miragon/modeler-suite/issues/583)) ([47c7c5d](https://github.com/Miragon/modeler-suite/commit/47c7c5d86def0e48f43ad934318d0a7855d41aba)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)


### Bug Fixes

* bundle Geist in the Orca plugins again now that Orca's directory accepts web fonts ([#587](https://github.com/Miragon/modeler-suite/issues/587)) ([85c4fd5](https://github.com/Miragon/modeler-suite/commit/85c4fd5d165a9a63b574de9d584f7e8593c83977))

## [0.1.3](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.1.2...event-storming-orca-v0.1.3) (2026-11-07)


### Bug Fixes

* bundle only zod's English messages in the Orca plugins ([#571](https://github.com/Miragon/modeler-suite/issues/571)) ([dbe0258](https://github.com/Miragon/modeler-suite/commit/dbe0258ee6e80897af3b637ca87b22ca4849217a))

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.1.1...event-storming-orca-v0.1.2) (2026-11-07)


### Bug Fixes

* ship the Orca plugins without sourcemaps ([#565](https://github.com/Miragon/modeler-suite/issues/565)) ([32241a3](https://github.com/Miragon/modeler-suite/commit/32241a33cc36a13ec7720719cb5eaec7b425d0fb)), closes [#563](https://github.com/Miragon/modeler-suite/issues/563)

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.1.0...event-storming-orca-v0.1.1) (2026-11-05)


### Bug Fixes

* ship the Orca plugins without web fonts so Orca's plugin directory lists them ([#559](https://github.com/Miragon/modeler-suite/issues/559)) ([b4047c1](https://github.com/Miragon/modeler-suite/commit/b4047c15c207848eea5ac5bd699413e0ba2e07f7)), closes [#557](https://github.com/Miragon/modeler-suite/issues/557)

## 0.1.0 (2026-11-05)


### Features

* **event-storming:** open .storm files in Orca ([#543](https://github.com/Miragon/modeler-suite/issues/543)) ([f3db879](https://github.com/Miragon/modeler-suite/commit/f3db87940b5ef9b224d9fe4ab4ef0f38c00bca7a)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * event-storming-ide-editor bumped from 0.0.0 to 0.0.1

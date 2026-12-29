# Changelog

## [0.6.1](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.6.0...event-storming-dsl-v0.6.1) (2026-12-29)


### Bug Fixes

* use the standard folder layout in the modelers' skills ([#807](https://github.com/Miragon/modeler-suite/issues/807)) ([dcaab79](https://github.com/Miragon/modeler-suite/commit/dcaab79be823ad00be11142ff721258febca1f4f))

## [0.6.0](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.5.0...event-storming-dsl-v0.6.0) (2026-12-22)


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
    * @miragon/event-storming-schema-model bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.4.0...event-storming-dsl-v0.5.0) (2026-12-19)


### Features

* **event-storming:** codes on parse diagnostics and the id allocator exported ([#757](https://github.com/Miragon/modeler-suite/issues/757)) ([7c8fdbc](https://github.com/Miragon/modeler-suite/commit/7c8fdbcad3566a43f6d39b2737dd396caa19398e))
* newModelText for every modeler ([#758](https://github.com/Miragon/modeler-suite/issues/758)) ([a4adc98](https://github.com/Miragon/modeler-suite/commit/a4adc98bb2387022ad45f632b72e5f6ce3b2c12f))

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.3.4...event-storming-dsl-v0.4.0) (2026-11-09)


### Features

* **event-storming:** merge an outside write into a draft ([#575](https://github.com/Miragon/modeler-suite/issues/575)) ([1bbf331](https://github.com/Miragon/modeler-suite/commit/1bbf33112aecce65d0f9e9a56d6eeab5dd6dadc7)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)

## [0.3.4](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.3.3...event-storming-dsl-v0.3.4) (2026-10-30)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.3.0 to 0.3.1

## [0.3.3](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.3.2...event-storming-dsl-v0.3.3) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.2.3 to 0.3.0

## [0.3.2](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.3.1...event-storming-dsl-v0.3.2) (2026-10-25)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.2.2 to 0.2.3

## [0.3.1](https://github.com/Miragon/event-storming-modeler/compare/dsl-v0.3.0...dsl-v0.3.1) (2026-10-22)


### Bug Fixes

* keep the open board when a JSON board lies beyond ±1e38 ([#55](https://github.com/Miragon/event-storming-modeler/issues/55)) ([ad72b03](https://github.com/Miragon/event-storming-modeler/commit/ad72b03ff57b8b7614e191a224836e734b33e70a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.2.1 to 0.2.2

## [0.3.0](https://github.com/Miragon/event-storming-modeler/compare/dsl-v0.2.2...dsl-v0.3.0) (2026-10-19)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code ([#38](https://github.com/Miragon/event-storming-modeler/issues/38)) ([b15f652](https://github.com/Miragon/event-storming-modeler/commit/b15f6520949705d14ec054ed5df9548d6d2a5d22))
* **webapp:** move the web app onto the shared modeler shell's web chrome ([#39](https://github.com/Miragon/event-storming-modeler/issues/39)) ([03e9792](https://github.com/Miragon/event-storming-modeler/commit/03e979247fc84111a03b111d6ff260f2db558bb2))

## [0.2.2](https://github.com/Miragon/event-storming-modeler/compare/dsl-v0.2.1...dsl-v0.2.2) (2026-09-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.2.0 to 0.2.1

## [0.2.1](https://github.com/Miragon/event-storming-modeler/compare/dsl-v0.2.0...dsl-v0.2.1) (2026-09-04)


### Bug Fixes

* **example:** label the checkout board as a design-level session ([#9](https://github.com/Miragon/event-storming-modeler/issues/9)) ([deb5762](https://github.com/Miragon/event-storming-modeler/commit/deb5762d418b966e49d461477fc14ae28e8d8117))

## [0.2.0](https://github.com/Miragon/event-storming-modeler/compare/dsl-v0.1.0...dsl-v0.2.0) (2026-09-02)


### Features

* actors and hotspots can be pinned onto host stickies ([6a53170](https://github.com/Miragon/event-storming-modeler/commit/6a53170b6d320ac0ae0bea42a99bc7e12c16b90c))
* adapt the modeler from wardley maps to event storming ([be69b3c](https://github.com/Miragon/event-storming-modeler/commit/be69b3ca0a0b8c9c2e77c8107c80f2c80ac1ce88))
* duplicate sticky labels via internal element ids ([b2a89ae](https://github.com/Miragon/event-storming-modeler/commit/b2a89ae48bdee06f474eda3915c0f0ea2fbe35f0))
* event storming modeler ([4c2163e](https://github.com/Miragon/event-storming-modeler/commit/4c2163eb41a7116680deb2bb74e39fc34a84f72d))
* notes are attachable like actors and hotspots ([506330b](https://github.com/Miragon/event-storming-modeler/commit/506330bda0d6308b30c140c9eed60bcf3b6ca156))
* notes are freely resizable ([0177519](https://github.com/Miragon/event-storming-modeler/commit/0177519dd484b5b6da5b6b0ac6d791d319e4660f))
* workshop levels filter the creation surfaces ([169b18b](https://github.com/Miragon/event-storming-modeler/commit/169b18bef162f5699f7de347e9e534747f8bccee))
* WYSIWYG notes with bold/italic/bullets and per-note text alignment ([1c40eab](https://github.com/Miragon/event-storming-modeler/commit/1c40eab47043e1d278cf3ccbaf6e7da350eb2f84))


### Bug Fixes

* example repeats the Order aggregate instead of arrowing backwards ([aee5949](https://github.com/Miragon/event-storming-modeler/commit/aee594940525e353cec7e683b44464384a24eb63))
* harden the DSL round-trip and renderer editing after adversarial review ([718b933](https://github.com/Miragon/event-storming-modeler/commit/718b933ee29f48ac18defc0c8ea999a8365779a9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.1.0 to 0.2.0

## Changelog

Project started at 0.1.0, based on the wardley-maps-modeler codebase.

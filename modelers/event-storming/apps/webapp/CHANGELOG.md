# Changelog

## [0.10.2](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.10.1...event-storming-webapp-v0.10.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.6.0 to 0.6.1
    * @miragon/event-storming-renderer bumped from 0.12.0 to 0.12.1

## [0.10.1](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.10.0...event-storming-webapp-v0.10.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.9.2...event-storming-webapp-v0.10.0) (2026-12-22)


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
    * @miragon/event-storming-schema-model bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0

## [0.9.2](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.9.1...event-storming-webapp-v0.9.2) (2026-12-19)


### Bug Fixes

* refuse share links that inflate past five mebibytes ([#743](https://github.com/Miragon/modeler-suite/issues/743)) ([80321bc](https://github.com/Miragon/modeler-suite/commit/80321bcc730c8da41df55da1d65288b395a1aa0d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/event-storming-renderer bumped from 0.11.0 to 0.11.1
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0

## [0.9.1](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.9.0...event-storming-webapp-v0.9.1) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.9...event-storming-webapp-v0.9.0) (2026-12-08)


### Features

* **shell:** generate web app head metadata from a modeler listing ([#694](https://github.com/Miragon/modeler-suite/issues/694)) ([f94bb20](https://github.com/Miragon/modeler-suite/commit/f94bb2039e9d502e5399d10f4b63118650a82042)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)
* **shell:** prerender the start screen into the web app html ([#697](https://github.com/Miragon/modeler-suite/issues/697)) ([776ac01](https://github.com/Miragon/modeler-suite/commit/776ac013a0c672e00105a877423c7559e677ff58))


### Bug Fixes

* serve real 404s and head metadata in the web apps ([#692](https://github.com/Miragon/modeler-suite/issues/692)) ([3700472](https://github.com/Miragon/modeler-suite/commit/3700472288a92aa26a50e1676dfa715963eaeee4)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.8.9](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.8...event-storming-webapp-v0.8.9) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.10.0 to 0.11.0
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0

## [0.8.8](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.7...event-storming-webapp-v0.8.8) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.8.7](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.6...event-storming-webapp-v0.8.7) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.8.6](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.5...event-storming-webapp-v0.8.6) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.8.5](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.4...event-storming-webapp-v0.8.5) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.8.4](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.3...event-storming-webapp-v0.8.4) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.4 to 0.4.0
    * @miragon/event-storming-renderer bumped from 0.9.0 to 0.10.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0

## [0.8.3](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.2...event-storming-webapp-v0.8.3) (2026-11-05)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0

## [0.8.2](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.1...event-storming-webapp-v0.8.2) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0

## [0.8.1](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.8.0...event-storming-webapp-v0.8.1) (2026-10-30)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.8.0 to 0.9.0
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0

## [0.8.0](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.7.2...event-storming-webapp-v0.8.0) (2026-10-30)


### Features

* **event-storming:** deprecate createShortcutsDialog and its types of event-storming-renderer, removed in event-storming-renderer 0.9.0 ([#262](https://github.com/Miragon/modeler-suite/issues/262)) ([2f9d328](https://github.com/Miragon/modeler-suite/commit/2f9d328a6882ed2b6d534db8c6f16890b4793e10))
* **event-storming:** implement the contract's interaction and appearance surfaces ([#281](https://github.com/Miragon/modeler-suite/issues/281)) ([59a0dd9](https://github.com/Miragon/modeler-suite/commit/59a0dd962ec70582745183d6d6dc857b11f446b5))
* **event-storming:** use the shell's shortcuts dialog and PNG export ([#270](https://github.com/Miragon/modeler-suite/issues/270)) ([2f9d328](https://github.com/Miragon/modeler-suite/commit/2f9d328a6882ed2b6d534db8c6f16890b4793e10))


### Bug Fixes

* **event-storming:** leave placeholder-labelled aggregates out of the aggregates dialog ([#313](https://github.com/Miragon/modeler-suite/issues/313)) ([909e192](https://github.com/Miragon/modeler-suite/commit/909e192e2d0778d62be02703a3f301a1c7a804de))
* **event-storming:** let an import called during a drop wait until the drop has ended ([59a0dd9](https://github.com/Miragon/modeler-suite/commit/59a0dd962ec70582745183d6d6dc857b11f446b5))
* **event-storming:** report an edit made while an import waits for the annotation font ([59a0dd9](https://github.com/Miragon/modeler-suite/commit/59a0dd962ec70582745183d6d6dc857b11f446b5))
* **event-storming:** treat the default name of any sticky kind as a placeholder ([#323](https://github.com/Miragon/modeler-suite/issues/323)) ([27ebeb9](https://github.com/Miragon/modeler-suite/commit/27ebeb966f8b12732c82821818da1fede09346a9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.3 to 0.3.4
    * @miragon/event-storming-renderer bumped from 0.7.0 to 0.8.0
    * @miragon/event-storming-schema-model bumped from 0.3.0 to 0.3.1
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0

## [0.7.2](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.7.1...event-storming-webapp-v0.7.2) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.2 to 0.3.3
    * @miragon/event-storming-renderer bumped from 0.6.0 to 0.7.0
    * @miragon/event-storming-schema-model bumped from 0.2.3 to 0.3.0
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0

## [0.7.1](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.7.0...event-storming-webapp-v0.7.1) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.5.1 to 0.6.0

## [0.7.0](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.6.1...event-storming-webapp-v0.7.0) (2026-10-25)


### Features

* **shell:** run the kit per document and check that an empty file opens at 100 % with its hint ([#157](https://github.com/Miragon/modeler-suite/issues/157)) ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **shell:** treat EditContext and Monaco editors as text fields ([#137](https://github.com/Miragon/modeler-suite/issues/137)) ([ebacfca](https://github.com/Miragon/modeler-suite/commit/ebacfcacbadb6359d6acb2401486a6e9a8da5669))


### Bug Fixes

* **context-maps:** show the empty-file hint on an empty map after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **event-storming:** show the empty-file hint on an empty board after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **plugin:** show the empty-file hint after "New diagram" in the new-modeler template's web app ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **team-topologies:** show the empty-file hint on an empty diagram after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **value-chain:** show the empty-file hint on an empty diagram after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.1 to 0.3.2
    * @miragon/event-storming-renderer bumped from 0.5.0 to 0.5.1
    * @miragon/event-storming-schema-model bumped from 0.2.2 to 0.2.3
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0

## [0.6.1](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.6.0...webapp-v0.6.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1, whose VS Code driver retries a missed theme switch ([#62](https://github.com/Miragon/event-storming-modeler/issues/62)) ([e564e9d](https://github.com/Miragon/event-storming-modeler/commit/e564e9dbb54ad48168d467240a4e4eb23a17f76b))

## [0.6.0](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.5.1...webapp-v0.6.0) (2026-10-23)


### Features

* **renderer:** report the board's content bounds (modeler-api 1.3); the apps fit to them with modeler-shell 0.4.0 ([#60](https://github.com/Miragon/event-storming-modeler/issues/60)) ([d4b1689](https://github.com/Miragon/event-storming-modeler/commit/d4b168964d67d09f52c162b5cc89fb8064733b48))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.4.1 to 0.5.0

## [0.5.1](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.5.0...webapp-v0.5.1) (2026-10-22)


### Bug Fixes

* keep the open board when a JSON board lies beyond ±1e38 ([#55](https://github.com/Miragon/event-storming-modeler/issues/55)) ([ad72b03](https://github.com/Miragon/event-storming-modeler/commit/ad72b03ff57b8b7614e191a224836e734b33e70a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.0 to 0.3.1
    * @miragon/event-storming-renderer bumped from 0.4.0 to 0.4.1
    * @miragon/event-storming-schema-model bumped from 0.2.1 to 0.2.2

## [0.5.0](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.4.0...webapp-v0.5.0) (2026-10-21)


### Features

* give new stickies random ids and implement modeler-api contract 1.2 ([#41](https://github.com/Miragon/event-storming-modeler/issues/41)) ([6fe94e7](https://github.com/Miragon/event-storming-modeler/commit/6fe94e7adfe2df27f07658093ef4ac1c5c13e94b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.3.0 to 0.4.0

## [0.4.0](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.3.0...webapp-v0.4.0) (2026-10-19)


### Features

* **webapp:** move the web app onto the shared modeler shell's web chrome ([#39](https://github.com/Miragon/event-storming-modeler/issues/39)) ([03e9792](https://github.com/Miragon/event-storming-modeler/commit/03e979247fc84111a03b111d6ff260f2db558bb2))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.2.2 to 0.3.0
    * @miragon/event-storming-renderer bumped from 0.2.2 to 0.3.0

## [0.3.0](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.2.2...webapp-v0.3.0) (2026-10-08)


### Features

* use the Event Storming modeler icon for the webapp and VS Code extension ([#32](https://github.com/Miragon/event-storming-modeler/issues/32)) ([7378172](https://github.com/Miragon/event-storming-modeler/commit/7378172b684f3d4f743f793fbee37801007a2f95))

## [0.2.2](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.2.1...webapp-v0.2.2) (2026-09-22)


### Bug Fixes

* **deps:** move shared runtime deps to peerDependencies ([#22](https://github.com/Miragon/event-storming-modeler/issues/22)) ([c950b3b](https://github.com/Miragon/event-storming-modeler/commit/c950b3b285e622a2652dcb053e9f88a21d58f4dd))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.2.1 to 0.2.2
    * @miragon/event-storming-renderer bumped from 0.2.1 to 0.2.2
    * @miragon/event-storming-schema-model bumped from 0.2.0 to 0.2.1

## [0.2.1](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.2.0...webapp-v0.2.1) (2026-09-04)


### Bug Fixes

* **example:** label the checkout board as a design-level session ([#9](https://github.com/Miragon/event-storming-modeler/issues/9)) ([deb5762](https://github.com/Miragon/event-storming-modeler/commit/deb5762d418b966e49d461477fc14ae28e8d8117))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.2.0 to 0.2.1
    * @miragon/event-storming-renderer bumped from 0.2.0 to 0.2.1

## [0.2.0](https://github.com/Miragon/event-storming-modeler/compare/webapp-v0.1.0...webapp-v0.2.0) (2026-09-02)


### Features

* adapt the modeler from wardley maps to event storming ([be69b3c](https://github.com/Miragon/event-storming-modeler/commit/be69b3ca0a0b8c9c2e77c8107c80f2c80ac1ce88))
* event storming modeler ([4c2163e](https://github.com/Miragon/event-storming-modeler/commit/4c2163eb41a7116680deb2bb74e39fc34a84f72d))
* toggleable type captions at the bottom of every sticky ([c35b5cc](https://github.com/Miragon/event-storming-modeler/commit/c35b5ccf3074d0e6b8e296fc1c304b3b46baf6b4))
* workshop levels filter the creation surfaces ([169b18b](https://github.com/Miragon/event-storming-modeler/commit/169b18bef162f5699f7de347e9e534747f8bccee))


### Bug Fixes

* example repeats the Order aggregate instead of arrowing backwards ([aee5949](https://github.com/Miragon/event-storming-modeler/commit/aee594940525e353cec7e683b44464384a24eb63))
* harden the DSL round-trip and renderer editing after adversarial review ([718b933](https://github.com/Miragon/event-storming-modeler/commit/718b933ee29f48ac18defc0c8ea999a8365779a9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.1.0 to 0.2.0
    * @miragon/event-storming-renderer bumped from 0.1.0 to 0.2.0
    * @miragon/event-storming-schema-model bumped from 0.1.0 to 0.2.0

## Changelog

Project started at 0.1.0, based on the wardley-maps-modeler codebase.

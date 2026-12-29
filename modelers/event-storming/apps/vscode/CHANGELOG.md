# Changelog

## [0.11.1](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.11.0...event-storming-vscode-v0.11.1) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.6.0 to 0.6.1
    * @miragon/event-storming-renderer bumped from 0.12.0 to 0.12.1
    * event-storming-ide-editor bumped from 0.1.1 to 0.1.2

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.10.1...event-storming-vscode-v0.11.0) (2026-12-28)


### Features

* **shell:** share designIQ co-writers' pointers in the diagram-js editors ([#763](https://github.com/Miragon/modeler-suite/issues/763)) ([0ddb337](https://github.com/Miragon/modeler-suite/commit/0ddb3374c255215f9152bb369886f765bc3504a7))
* **shell:** show designIQ co-writers' selections in the VS Code editors ([#762](https://github.com/Miragon/modeler-suite/issues/762)) ([69f4fff](https://github.com/Miragon/modeler-suite/commit/69f4fff58f5dc5d6190e9d10e3a3f17682a36164))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * event-storming-ide-editor bumped from 0.1.0 to 0.1.1

## [0.10.1](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.10.0...event-storming-vscode-v0.10.1) (2026-12-22)


### Bug Fixes

* send the extensions' marketplace questions to GitHub issues ([#786](https://github.com/Miragon/modeler-suite/issues/786)) ([ba1777f](https://github.com/Miragon/modeler-suite/commit/ba1777fddc39f177b21fe7a9e003b560f6fe930c))

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.11...event-storming-vscode-v0.10.0) (2026-12-22)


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
    * event-storming-ide-editor bumped from 0.0.10 to 0.1.0

## [0.9.11](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.10...event-storming-vscode-v0.9.11) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/event-storming-renderer bumped from 0.11.0 to 0.11.1
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * event-storming-ide-editor bumped from 0.0.9 to 0.0.10

## [0.9.10](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.9...event-storming-vscode-v0.9.10) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * event-storming-ide-editor bumped from 0.0.8 to 0.0.9

## [0.9.9](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.8...event-storming-vscode-v0.9.9) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * event-storming-ide-editor bumped from 0.0.7 to 0.0.8

## [0.9.8](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.7...event-storming-vscode-v0.9.8) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.10.0 to 0.11.0
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * event-storming-ide-editor bumped from 0.0.6 to 0.0.7

## [0.9.7](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.6...event-storming-vscode-v0.9.7) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * event-storming-ide-editor bumped from 0.0.5 to 0.0.6

## [0.9.6](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.5...event-storming-vscode-v0.9.6) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * event-storming-ide-editor bumped from 0.0.4 to 0.0.5

## [0.9.5](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.4...event-storming-vscode-v0.9.5) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * event-storming-ide-editor bumped from 0.0.3 to 0.0.4

## [0.9.4](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.3...event-storming-vscode-v0.9.4) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * event-storming-ide-editor bumped from 0.0.2 to 0.0.3

## [0.9.3](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.2...event-storming-vscode-v0.9.3) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.4 to 0.4.0
    * @miragon/event-storming-renderer bumped from 0.9.0 to 0.10.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * event-storming-ide-editor bumped from 0.0.1 to 0.0.2

## [0.9.2](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.1...event-storming-vscode-v0.9.2) (2026-11-05)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * event-storming-ide-editor bumped from 0.0.0 to 0.0.1

## [0.9.1](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.0...event-storming-vscode-v0.9.1) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.8.0...event-storming-vscode-v0.9.0) (2026-10-30)


### Features

* export images and create new diagrams from an example through the shared dialogs, and ask before replacing an existing file ([#503](https://github.com/Miragon/modeler-suite/issues/503)) ([f4f719c](https://github.com/Miragon/modeler-suite/commit/f4f719c581f21c79b0d1c8cdbb35bf98fa398f89))


### Bug Fixes

* **event-storming:** end a drawing's point drag by its handle without a change when the board turns read-only, and keep the drawing selected ([0a69710](https://github.com/Miragon/modeler-suite/commit/0a69710e91c4074e0f57bfa0624966e1e66bfa20))
* **event-storming:** end a drawing's point drag without a change when the board turns read-only, and keep the spelling dots steady while a file is typed ([#500](https://github.com/Miragon/modeler-suite/issues/500)) ([0a69710](https://github.com/Miragon/modeler-suite/commit/0a69710e91c4074e0f57bfa0624966e1e66bfa20))
* **event-storming:** keep the dots that mark a name's other spellings on the board while the .storm file is typed in VS Code, and hide them only once the file has stayed invalid for 800ms ([0a69710](https://github.com/Miragon/modeler-suite/commit/0a69710e91c4074e0f57bfa0624966e1e66bfa20))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.8.0 to 0.9.0
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0

## [0.8.0](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.7.1...event-storming-vscode-v0.8.0) (2026-10-30)


### Features

* **event-storming:** deprecate createShortcutsDialog and its types of event-storming-renderer, removed in event-storming-renderer 0.9.0 ([#262](https://github.com/Miragon/modeler-suite/issues/262)) ([2f9d328](https://github.com/Miragon/modeler-suite/commit/2f9d328a6882ed2b6d534db8c6f16890b4793e10))
* **event-storming:** implement the contract's interaction and appearance surfaces ([#281](https://github.com/Miragon/modeler-suite/issues/281)) ([59a0dd9](https://github.com/Miragon/modeler-suite/commit/59a0dd962ec70582745183d6d6dc857b11f446b5))
* **event-storming:** sync the diagram with its file through the modeler shell ([#332](https://github.com/Miragon/modeler-suite/issues/332)) ([fd58df3](https://github.com/Miragon/modeler-suite/commit/fd58df31d3dd854058204cb64180456fb0af7954))
* **event-storming:** use the shell's shortcuts dialog and PNG export ([#270](https://github.com/Miragon/modeler-suite/issues/270)) ([2f9d328](https://github.com/Miragon/modeler-suite/commit/2f9d328a6882ed2b6d534db8c6f16890b4793e10))


### Bug Fixes

* **event-storming:** leave placeholder-labelled aggregates out of the aggregates dialog ([#313](https://github.com/Miragon/modeler-suite/issues/313)) ([909e192](https://github.com/Miragon/modeler-suite/commit/909e192e2d0778d62be02703a3f301a1c7a804de))
* **event-storming:** let an import called during a drop wait until the drop has ended ([59a0dd9](https://github.com/Miragon/modeler-suite/commit/59a0dd962ec70582745183d6d6dc857b11f446b5))
* **event-storming:** report a failed SVG or JSON export in the webview's own words ([#288](https://github.com/Miragon/modeler-suite/issues/288)) ([e9bd23a](https://github.com/Miragon/modeler-suite/commit/e9bd23ac8bb7174853daae3d4932d867013f7059))
* **event-storming:** report an edit made while an import waits for the annotation font ([59a0dd9](https://github.com/Miragon/modeler-suite/commit/59a0dd962ec70582745183d6d6dc857b11f446b5))
* **event-storming:** treat the default name of any sticky kind as a placeholder ([#323](https://github.com/Miragon/modeler-suite/issues/323)) ([27ebeb9](https://github.com/Miragon/modeler-suite/commit/27ebeb966f8b12732c82821818da1fede09346a9))
* open the source beside the diagram from the walkthrough, also after a reload ([#308](https://github.com/Miragon/modeler-suite/issues/308)) ([cc4db96](https://github.com/Miragon/modeler-suite/commit/cc4db96f54b2cd4df93e56fa6b28233cd8940d25))
* say what to do when an exported file can't be written, in every extension ([#295](https://github.com/Miragon/modeler-suite/issues/295)) ([a76a4fd](https://github.com/Miragon/modeler-suite/commit/a76a4fd536b8294ff238850da57f14113cceaa9f))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.3 to 0.3.4
    * @miragon/event-storming-renderer bumped from 0.7.0 to 0.8.0
    * @miragon/event-storming-schema-model bumped from 0.3.0 to 0.3.1
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0

## [0.7.1](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.7.0...event-storming-vscode-v0.7.1) (2026-10-28)


### Bug Fixes

* open the source to the side from the walkthrough in every extension ([#244](https://github.com/Miragon/modeler-suite/issues/244)) ([6325498](https://github.com/Miragon/modeler-suite/commit/632549862937500d1a73075711430959c09b5e39))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.2 to 0.3.3
    * @miragon/event-storming-renderer bumped from 0.6.0 to 0.7.0
    * @miragon/event-storming-schema-model bumped from 0.2.3 to 0.3.0
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0

## [0.7.0](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.6.2...event-storming-vscode-v0.7.0) (2026-10-28)


### Features

* add New … from Example to the New File menu of every extension ([#196](https://github.com/Miragon/modeler-suite/issues/196)) ([e1d5541](https://github.com/Miragon/modeler-suite/commit/e1d55415fbab56ce8e669406efab7a6ef677563d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.5.1 to 0.6.0

## [0.6.2](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.6.1...event-storming-vscode-v0.6.2) (2026-10-25)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.1 to 0.3.2
    * @miragon/event-storming-renderer bumped from 0.5.0 to 0.5.1
    * @miragon/event-storming-schema-model bumped from 0.2.2 to 0.2.3
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0

## [0.6.1](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.6.0...vscode-v0.6.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1, whose VS Code driver retries a missed theme switch ([#62](https://github.com/Miragon/event-storming-modeler/issues/62)) ([e564e9d](https://github.com/Miragon/event-storming-modeler/commit/e564e9dbb54ad48168d467240a4e4eb23a17f76b))

## [0.6.0](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.5.1...vscode-v0.6.0) (2026-10-23)


### Features

* **renderer:** report the board's content bounds (modeler-api 1.3); the apps fit to them with modeler-shell 0.4.0 ([#60](https://github.com/Miragon/event-storming-modeler/issues/60)) ([d4b1689](https://github.com/Miragon/event-storming-modeler/commit/d4b168964d67d09f52c162b5cc89fb8064733b48))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.4.1 to 0.5.0

## [0.5.1](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.5.0...vscode-v0.5.1) (2026-10-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.3.0 to 0.3.1
    * @miragon/event-storming-renderer bumped from 0.4.0 to 0.4.1
    * @miragon/event-storming-schema-model bumped from 0.2.1 to 0.2.2

## [0.5.0](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.4.0...vscode-v0.5.0) (2026-10-21)


### Features

* give new stickies random ids and implement modeler-api contract 1.2 ([#41](https://github.com/Miragon/event-storming-modeler/issues/41)) ([6fe94e7](https://github.com/Miragon/event-storming-modeler/commit/6fe94e7adfe2df27f07658093ef4ac1c5c13e94b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-renderer bumped from 0.3.0 to 0.4.0

## [0.4.0](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.3.0...vscode-v0.4.0) (2026-10-19)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code ([#38](https://github.com/Miragon/event-storming-modeler/issues/38)) ([b15f652](https://github.com/Miragon/event-storming-modeler/commit/b15f6520949705d14ec054ed5df9548d6d2a5d22))
* **webapp:** move the web app onto the shared modeler shell's web chrome ([#39](https://github.com/Miragon/event-storming-modeler/issues/39)) ([03e9792](https://github.com/Miragon/event-storming-modeler/commit/03e979247fc84111a03b111d6ff260f2db558bb2))


### Bug Fixes

* **vscode:** keep the webview chrome light in dark VS Code themes ([#35](https://github.com/Miragon/event-storming-modeler/issues/35)) ([438e913](https://github.com/Miragon/event-storming-modeler/commit/438e9135d30bdff70b22377784a53b4cdfa0c02f))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.2.2 to 0.3.0
    * @miragon/event-storming-renderer bumped from 0.2.2 to 0.3.0

## [0.3.0](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.2.2...vscode-v0.3.0) (2026-10-08)


### Features

* use the Event Storming modeler icon for the webapp and VS Code extension ([#32](https://github.com/Miragon/event-storming-modeler/issues/32)) ([7378172](https://github.com/Miragon/event-storming-modeler/commit/7378172b684f3d4f743f793fbee37801007a2f95))

## [0.2.2](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.2.1...vscode-v0.2.2) (2026-09-22)


### Bug Fixes

* **deps:** move shared runtime deps to peerDependencies ([#22](https://github.com/Miragon/event-storming-modeler/issues/22)) ([c950b3b](https://github.com/Miragon/event-storming-modeler/commit/c950b3b285e622a2652dcb053e9f88a21d58f4dd))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.2.1 to 0.2.2
    * @miragon/event-storming-renderer bumped from 0.2.1 to 0.2.2
    * @miragon/event-storming-schema-model bumped from 0.2.0 to 0.2.1

## [0.2.1](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.2.0...vscode-v0.2.1) (2026-09-04)


### Bug Fixes

* **example:** label the checkout board as a design-level session ([#9](https://github.com/Miragon/event-storming-modeler/issues/9)) ([deb5762](https://github.com/Miragon/event-storming-modeler/commit/deb5762d418b966e49d461477fc14ae28e8d8117))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.2.0 to 0.2.1
    * @miragon/event-storming-renderer bumped from 0.2.0 to 0.2.1

## [0.2.0](https://github.com/Miragon/event-storming-modeler/compare/vscode-v0.1.0...vscode-v0.2.0) (2026-09-02)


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

The project started at 0.1.0, based on the wardley-maps-modeler codebase.

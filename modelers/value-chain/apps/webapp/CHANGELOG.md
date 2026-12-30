# Changelog

## [0.12.1](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.12.0...value-chain-webapp-v0.12.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.11.2...value-chain-webapp-v0.12.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **value-chain:** @miragon/value-chain-renderer no longer exports mergeValueChainText. Use valueChainNotation.merge of @miragon/value-chain-schema-model/notation.
* **value-chain:** VcModeling of @miragon/value-chain-renderer no longer has a public updateProperties. Use updateLabel, setColor or setConnectionType.
* **value-chain:** @miragon/value-chain-renderer no longer exports VALUE_CHAIN_NOTATION, blobToBase64 or BLANK_DOCUMENT_NAME: use valueChainNotation.id, new ExportedBlob(blob).base64() of @miragon/modeler-shell/vscode/webview, and BLANK_DOCUMENT_NAME of @miragon/value-chain-schema-model.

### Features

* **value-chain:** documentFromText reads a .vc text in the schema model ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **value-chain:** the diagram's menu and shortcut tables in the renderer's ./diagram-menu entry ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d))
* **value-chain:** the notation's descriptor in the schema model's ./notation entry ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d))
* **value-chain:** the renderer's vendored tokens as package exports ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d))


### Bug Fixes

* **value-chain:** a kept diagram that no longer opens stays in the store until the next edit ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d))


### Code Refactoring

* **value-chain:** only the modeling writes an element's properties, one method per intent ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d))
* **value-chain:** remove the published API the new patterns replace ([22d836c](https://github.com/Miragon/modeler-suite/commit/22d836cf116d2b292ac391aa2d389e165e17e43d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * @miragon/value-chain-renderer bumped from 0.12.0 to 0.13.0
    * @miragon/value-chain-schema-model bumped from 0.8.0 to 0.9.0

## [0.11.2](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.11.1...value-chain-webapp-v0.11.2) (2026-12-19)


### Bug Fixes

* refuse share links that inflate past five mebibytes ([#743](https://github.com/Miragon/modeler-suite/issues/743)) ([80321bc](https://github.com/Miragon/modeler-suite/commit/80321bcc730c8da41df55da1d65288b395a1aa0d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/value-chain-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/value-chain-schema-model bumped from 0.7.3 to 0.8.0

## [0.11.1](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.11.0...value-chain-webapp-v0.11.1) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.6...value-chain-webapp-v0.11.0) (2026-12-08)


### Features

* **shell:** generate web app head metadata from a modeler listing ([#694](https://github.com/Miragon/modeler-suite/issues/694)) ([f94bb20](https://github.com/Miragon/modeler-suite/commit/f94bb2039e9d502e5399d10f4b63118650a82042)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)
* **shell:** prerender the start screen into the web app html ([#697](https://github.com/Miragon/modeler-suite/issues/697)) ([776ac01](https://github.com/Miragon/modeler-suite/commit/776ac013a0c672e00105a877423c7559e677ff58))


### Bug Fixes

* serve real 404s and head metadata in the web apps ([#692](https://github.com/Miragon/modeler-suite/issues/692)) ([3700472](https://github.com/Miragon/modeler-suite/commit/3700472288a92aa26a50e1676dfa715963eaeee4)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.10.6](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.5...value-chain-webapp-v0.10.6) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/value-chain-renderer bumped from 0.11.0 to 0.11.1

## [0.10.5](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.4...value-chain-webapp-v0.10.5) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.10.4](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.3...value-chain-webapp-v0.10.4) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.10.3](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.2...value-chain-webapp-v0.10.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.10.2](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.1...value-chain-webapp-v0.10.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.10.1](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.10.0...value-chain-webapp-v0.10.1) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/value-chain-renderer bumped from 0.10.0 to 0.11.0

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.9.2...value-chain-webapp-v0.10.0) (2026-11-05)


### Features

* **value-chain:** open value chain diagrams in Orca ([#545](https://github.com/Miragon/modeler-suite/issues/545)) ([39598d1](https://github.com/Miragon/modeler-suite/commit/39598d10ff8af6842d0730e585786094f23cc421)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0

## [0.9.2](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.9.1...value-chain-webapp-v0.9.2) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0

## [0.9.1](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.9.0...value-chain-webapp-v0.9.1) (2026-10-30)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0
    * @miragon/value-chain-renderer bumped from 0.9.0 to 0.10.0

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.8.2...value-chain-webapp-v0.9.0) (2026-10-30)


### Features

* **value-chain:** deprecate createShortcutsDialog and svgToPng of value-chain-renderer, removed in value-chain-renderer 0.10.0 ([f7ee57f](https://github.com/Miragon/modeler-suite/commit/f7ee57f2d6baf027d8a07f4d9b202f611b9abb21))
* **value-chain:** export the PNG on the canvas ground #F9F7F7 instead of white, set its labels in Geist, and warn when Geist couldn't be embedded ([f7ee57f](https://github.com/Miragon/modeler-suite/commit/f7ee57f2d6baf027d8a07f4d9b202f611b9abb21))
* **value-chain:** implement the contract's interaction and appearance surfaces ([#275](https://github.com/Miragon/modeler-suite/issues/275)) ([c9e91eb](https://github.com/Miragon/modeler-suite/commit/c9e91ebefc50e360cf09b0d7711327c434b6d8c4))
* **value-chain:** use the shell's shortcuts dialog and PNG export ([#265](https://github.com/Miragon/modeler-suite/issues/265)) ([f7ee57f](https://github.com/Miragon/modeler-suite/commit/f7ee57f2d6baf027d8a07f4d9b202f611b9abb21))


### Bug Fixes

* **value-chain:** let an import from the change listener of a drop wait until the drop has ended ([c9e91eb](https://github.com/Miragon/modeler-suite/commit/c9e91ebefc50e360cf09b0d7711327c434b6d8c4))
* **value-chain:** let clear() from the change listener of a drop wait until the drop has ended ([c9e91eb](https://github.com/Miragon/modeler-suite/commit/c9e91ebefc50e360cf09b0d7711327c434b6d8c4))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0
    * @miragon/value-chain-renderer bumped from 0.8.1 to 0.9.0
    * @miragon/value-chain-schema-model bumped from 0.7.2 to 0.7.3

## [0.8.2](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.8.1...value-chain-webapp-v0.8.2) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0
    * @miragon/value-chain-renderer bumped from 0.8.0 to 0.8.1
    * @miragon/value-chain-schema-model bumped from 0.7.1 to 0.7.2

## [0.8.1](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.8.0...value-chain-webapp-v0.8.1) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.7.2 to 0.8.0

## [0.8.0](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.7.1...value-chain-webapp-v0.8.0) (2026-10-25)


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
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0
    * @miragon/value-chain-renderer bumped from 0.7.1 to 0.7.2

## [0.7.1](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.7.0...webapp-v0.7.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1, whose VS Code driver retries a missed theme switch ([#52](https://github.com/Miragon/value-chain-modeler/issues/52)) ([0bfba64](https://github.com/Miragon/value-chain-modeler/commit/0bfba640b193bea799faf2415d007f02084b9f5c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.7.0 to 0.7.1
    * @miragon/value-chain-schema-model bumped from 0.7.0 to 0.7.1

## [0.7.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.6.1...webapp-v0.7.0) (2026-10-23)


### Features

* **renderer:** report the content bounds a host fits to (modeler-api 1.3) and adopt modeler-shell 0.4 ([#49](https://github.com/Miragon/value-chain-modeler/issues/49)) ([d19cdee](https://github.com/Miragon/value-chain-modeler/commit/d19cdeed3f0efe7d6f459a1c2bd67551e3432d5c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.6.1 to 0.7.0
    * @miragon/value-chain-schema-model bumped from 0.6.1 to 0.7.0

## [0.6.1](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.6.0...webapp-v0.6.1) (2026-10-21)


### Miscellaneous Chores

* **webapp:** Synchronize value-chain versions


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.6.0 to 0.6.1
    * @miragon/value-chain-schema-model bumped from 0.6.0 to 0.6.1

## [0.6.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.5.0...webapp-v0.6.0) (2026-10-21)


### Features

* share the runtime libs as peer dependencies, bound nesting depth, implement modeler-api 1.2 ([#31](https://github.com/Miragon/value-chain-modeler/issues/31)) ([7492c36](https://github.com/Miragon/value-chain-modeler/commit/7492c36e939a952173628d0fe8bf150db328a4fd))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.5.0 to 0.6.0
    * @miragon/value-chain-schema-model bumped from 0.5.0 to 0.6.0

## [0.5.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.4.0...webapp-v0.5.0) (2026-10-19)


### Features

* adopt @miragon/modeler-api and @miragon/modeler-shell in VS Code and the web app ([#28](https://github.com/Miragon/value-chain-modeler/issues/28)) ([a8eda83](https://github.com/Miragon/value-chain-modeler/commit/a8eda83e8a216a184c9f02f4f8d25d22292ed1a8))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.4.0 to 0.5.0
    * @miragon/value-chain-schema-model bumped from 0.4.0 to 0.5.0

## [0.4.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.3.0...webapp-v0.4.0) (2026-10-10)


### Miscellaneous Chores

* **webapp:** Synchronize value-chain versions


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/value-chain-schema-model bumped from 0.3.0 to 0.4.0

## [0.3.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.2.0...webapp-v0.3.0) (2026-10-08)


### Features

* Miragon modeler icon for the value chain modeler ([#20](https://github.com/Miragon/value-chain-modeler/issues/20)) ([f6d1a88](https://github.com/Miragon/value-chain-modeler/commit/f6d1a88a03ca36970d6753f73722fa5ab8bdc215))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.2.0 to 0.3.0
    * @miragon/value-chain-schema-model bumped from 0.2.0 to 0.3.0

## [0.2.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.1.0...webapp-v0.2.0) (2026-10-08)


### Features

* Miragon green front arrow in the logo ([d1f7d0c](https://github.com/Miragon/value-chain-modeler/commit/d1f7d0c57c18f32613834424c82837ccab4def4d))
* support *.vc files alongside *.vc.json ([4e97d1e](https://github.com/Miragon/value-chain-modeler/commit/4e97d1ef2e325811bfe4173884d775a85daa0a0e))


### Bug Fixes

* open blank documents as an empty diagram ([3e7d871](https://github.com/Miragon/value-chain-modeler/commit/3e7d87182d4ecc2c9eb59eb2abad6a9a9500cea5))
* open blank documents as an empty diagram; support *.vc; green logo arrow ([2c5679d](https://github.com/Miragon/value-chain-modeler/commit/2c5679d937e9100735b8dcd829e4d0397e88e215))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.1.0 to 0.2.0
    * @miragon/value-chain-schema-model bumped from 0.1.0 to 0.2.0

## [0.1.0](https://github.com/Miragon/value-chain-modeler/compare/webapp-v0.0.1...webapp-v0.1.0) (2026-10-08)


### Features

* value chain modeler — monorepo with renderer, webapp, VS Code extension, e2e and CI ([9983f71](https://github.com/Miragon/value-chain-modeler/commit/9983f710d333b5d8849f0ddc1066428b09311838))
* **webapp:** bpmn.io-style editor app ([7f00e45](https://github.com/Miragon/value-chain-modeler/commit/7f00e45295e09de01c2e3a44540a605c67068734))


### Bug Fixes

* **renderer:** kink-free column trunk and regenerated example routes ([04ddb1d](https://github.com/Miragon/value-chain-modeler/commit/04ddb1d627c0164c1a68ca49a52b5117542ed93e))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/value-chain-renderer bumped from 0.0.1 to 0.1.0
    * @miragon/value-chain-schema-model bumped from 0.0.1 to 0.1.0

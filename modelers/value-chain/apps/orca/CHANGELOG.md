# Changelog

## [0.5.1](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.5.0...value-chain-orca-v0.5.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * value-chain-ide-editor bumped from 0.2.0 to 0.2.1

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.8...value-chain-orca-v0.5.0) (2026-12-22)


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
    * value-chain-ide-editor bumped from 0.1.9 to 0.2.0

## [0.4.8](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.7...value-chain-orca-v0.4.8) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/value-chain-renderer bumped from 0.11.1 to 0.12.0
    * value-chain-ide-editor bumped from 0.1.8 to 0.1.9

## [0.4.7](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.6...value-chain-orca-v0.4.7) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * value-chain-ide-editor bumped from 0.1.7 to 0.1.8

## [0.4.6](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.5...value-chain-orca-v0.4.6) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * value-chain-ide-editor bumped from 0.1.6 to 0.1.7

## [0.4.5](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.4...value-chain-orca-v0.4.5) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/value-chain-renderer bumped from 0.11.0 to 0.11.1
    * value-chain-ide-editor bumped from 0.1.5 to 0.1.6

## [0.4.4](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.3...value-chain-orca-v0.4.4) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * value-chain-ide-editor bumped from 0.1.4 to 0.1.5

## [0.4.3](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.2...value-chain-orca-v0.4.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * value-chain-ide-editor bumped from 0.1.3 to 0.1.4

## [0.4.2](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.1...value-chain-orca-v0.4.2) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * value-chain-ide-editor bumped from 0.1.2 to 0.1.3

## [0.4.1](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.0...value-chain-orca-v0.4.1) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * value-chain-ide-editor bumped from 0.1.1 to 0.1.2

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.3.0...value-chain-orca-v0.4.0) (2026-11-09)


### ⚠ BREAKING CHANGES

* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580))

### Features

* open each modeler's example from Orca's Try it button and + menu ([#608](https://github.com/Miragon/modeler-suite/issues/608)) ([26aa275](https://github.com/Miragon/modeler-suite/commit/26aa2758376744a1c3d8544ea640bbd823f3f508))
* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580)) ([c4bc3be](https://github.com/Miragon/modeler-suite/commit/c4bc3be7b506381b08047fd0460e1336cf1a5fec)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/value-chain-renderer bumped from 0.10.0 to 0.11.0
    * value-chain-ide-editor bumped from 0.1.0 to 0.1.1

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.2.0...value-chain-orca-v0.3.0) (2026-11-07)


### Features

* show two features of each modeler on its Orca page ([#589](https://github.com/Miragon/modeler-suite/issues/589)) ([3a6f05b](https://github.com/Miragon/modeler-suite/commit/3a6f05bec6c99253e1fd2814a8d3984a7fe989be)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.1.3...value-chain-orca-v0.2.0) (2026-11-07)


### Features

* **value-chain:** show a cover and screenshots in Orca's plugin directory ([#586](https://github.com/Miragon/modeler-suite/issues/586)) ([e8306c4](https://github.com/Miragon/modeler-suite/commit/e8306c49e89030a814be9f591b09678f6ba282a3)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)


### Bug Fixes

* bundle Geist in the Orca plugins again now that Orca's directory accepts web fonts ([#587](https://github.com/Miragon/modeler-suite/issues/587)) ([85c4fd5](https://github.com/Miragon/modeler-suite/commit/85c4fd5d165a9a63b574de9d584f7e8593c83977))

## [0.1.3](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.1.2...value-chain-orca-v0.1.3) (2026-11-07)


### Bug Fixes

* bundle only zod's English messages in the Orca plugins ([#571](https://github.com/Miragon/modeler-suite/issues/571)) ([dbe0258](https://github.com/Miragon/modeler-suite/commit/dbe0258ee6e80897af3b637ca87b22ca4849217a))

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.1.1...value-chain-orca-v0.1.2) (2026-11-07)


### Bug Fixes

* ship the Orca plugins without sourcemaps ([#565](https://github.com/Miragon/modeler-suite/issues/565)) ([32241a3](https://github.com/Miragon/modeler-suite/commit/32241a33cc36a13ec7720719cb5eaec7b425d0fb)), closes [#563](https://github.com/Miragon/modeler-suite/issues/563)

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.1.0...value-chain-orca-v0.1.1) (2026-11-05)


### Bug Fixes

* ship the Orca plugins without web fonts so Orca's plugin directory lists them ([#559](https://github.com/Miragon/modeler-suite/issues/559)) ([b4047c1](https://github.com/Miragon/modeler-suite/commit/b4047c15c207848eea5ac5bd699413e0ba2e07f7)), closes [#557](https://github.com/Miragon/modeler-suite/issues/557)

## 0.1.0 (2026-11-05)


### Features

* **value-chain:** open value chain diagrams in Orca ([#545](https://github.com/Miragon/modeler-suite/issues/545)) ([39598d1](https://github.com/Miragon/modeler-suite/commit/39598d10ff8af6842d0730e585786094f23cc421)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * value-chain-ide-editor bumped from 0.0.0 to 0.1.0

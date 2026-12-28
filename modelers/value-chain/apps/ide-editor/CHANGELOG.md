# Changelog

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.2.0...value-chain-ide-editor-v0.2.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.9...value-chain-ide-editor-v0.2.0) (2026-12-22)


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

## [0.1.9](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.8...value-chain-ide-editor-v0.1.9) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/value-chain-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/value-chain-schema-model bumped from 0.7.3 to 0.8.0

## [0.1.8](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.7...value-chain-ide-editor-v0.1.8) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.1.7](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.6...value-chain-ide-editor-v0.1.7) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.1.6](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.5...value-chain-ide-editor-v0.1.6) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/value-chain-renderer bumped from 0.11.0 to 0.11.1

## [0.1.5](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.4...value-chain-ide-editor-v0.1.5) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.1.4](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.3...value-chain-ide-editor-v0.1.4) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.1.3](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.2...value-chain-ide-editor-v0.1.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.1...value-chain-ide-editor-v0.1.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.0...value-chain-ide-editor-v0.1.1) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/value-chain-renderer bumped from 0.10.0 to 0.11.0

## 0.1.0 (2026-11-05)


### Features

* **value-chain:** open value chain diagrams in Orca ([#545](https://github.com/Miragon/modeler-suite/issues/545)) ([39598d1](https://github.com/Miragon/modeler-suite/commit/39598d10ff8af6842d0730e585786094f23cc421)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0

# Changelog

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/value-chain-confluence-v0.2.0...value-chain-confluence-v0.2.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-confluence bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * value-chain-ide-editor bumped from 0.2.0 to 0.2.1

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/value-chain-confluence-v0.1.0...value-chain-confluence-v0.2.0) (2026-12-22)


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
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * @miragon/value-chain-renderer bumped from 0.12.0 to 0.13.0
    * @miragon/value-chain-schema-model bumped from 0.8.0 to 0.9.0
    * value-chain-ide-editor bumped from 0.1.9 to 0.2.0

## 0.1.0 (2026-12-19)


### Features

* **value-chain:** bring Value Chain to Confluence ([#733](https://github.com/Miragon/modeler-suite/issues/733)) ([bfa564d](https://github.com/Miragon/modeler-suite/commit/bfa564d6d0ddd77aa0b798e7d10477ad1b45e646)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-confluence bumped from 0.0.0 to 0.1.0
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/value-chain-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/value-chain-schema-model bumped from 0.7.3 to 0.8.0
    * value-chain-ide-editor bumped from 0.1.8 to 0.1.9

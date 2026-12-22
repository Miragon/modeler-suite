# Changelog

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/value-chain-schema-model-v0.8.0...value-chain-schema-model-v0.9.0) (2026-12-22)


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
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0

## [0.8.0](https://github.com/Miragon/modeler-suite/compare/value-chain-schema-model-v0.7.3...value-chain-schema-model-v0.8.0) (2026-12-19)


### Features

* newModelText for every modeler ([#758](https://github.com/Miragon/modeler-suite/issues/758)) ([a4adc98](https://github.com/Miragon/modeler-suite/commit/a4adc98bb2387022ad45f632b72e5f6ce3b2c12f))

## [0.7.3](https://github.com/Miragon/modeler-suite/compare/value-chain-schema-model-v0.7.2...value-chain-schema-model-v0.7.3) (2026-10-30)


### Bug Fixes

* **value-chain:** count only the entries a shared value repeats when serializing ([#300](https://github.com/Miragon/modeler-suite/issues/300)) ([0202dd6](https://github.com/Miragon/modeler-suite/commit/0202dd639d977826cfcb522a13f23ef342de9349))

## [0.7.2](https://github.com/Miragon/modeler-suite/compare/value-chain-schema-model-v0.7.1...value-chain-schema-model-v0.7.2) (2026-10-28)


### Bug Fixes

* **value-chain:** bound the nesting check's memory and issues ([#223](https://github.com/Miragon/modeler-suite/issues/223)) ([308afe3](https://github.com/Miragon/modeler-suite/commit/308afe3e0f110c130e8920a4da271e7f2b5a5334))
* **value-chain:** serialize a document whose objects are shared without a cycle ([#240](https://github.com/Miragon/modeler-suite/issues/240)) ([a9feea0](https://github.com/Miragon/modeler-suite/commit/a9feea08987102ee0e7f94bd77c928e0fa75e40e))

## [0.7.1](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.7.0...schema-model-v0.7.1) (2026-10-23)


### Miscellaneous Chores

* **schema-model:** Synchronize value-chain versions

## [0.7.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.6.1...schema-model-v0.7.0) (2026-10-23)


### Miscellaneous Chores

* **schema-model:** Synchronize value-chain versions

## [0.6.1](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.6.0...schema-model-v0.6.1) (2026-10-21)


### Miscellaneous Chores

* **schema-model:** Synchronize value-chain versions

## [0.6.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.5.0...schema-model-v0.6.0) (2026-10-21)


### Features

* share the runtime libs as peer dependencies, bound nesting depth, implement modeler-api 1.2 ([#31](https://github.com/Miragon/value-chain-modeler/issues/31)) ([7492c36](https://github.com/Miragon/value-chain-modeler/commit/7492c36e939a952173628d0fe8bf150db328a4fd))

## [0.5.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.4.0...schema-model-v0.5.0) (2026-10-19)


### Features

* adopt @miragon/modeler-api and @miragon/modeler-shell in VS Code and the web app ([#28](https://github.com/Miragon/value-chain-modeler/issues/28)) ([a8eda83](https://github.com/Miragon/value-chain-modeler/commit/a8eda83e8a216a184c9f02f4f8d25d22292ed1a8))

## [0.4.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.3.0...schema-model-v0.4.0) (2026-10-10)


### Miscellaneous Chores

* **schema-model:** Synchronize value-chain versions

## [0.3.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.2.0...schema-model-v0.3.0) (2026-10-08)


### Miscellaneous Chores

* **schema-model:** Synchronize value-chain versions

## [0.2.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.1.0...schema-model-v0.2.0) (2026-10-08)


### Features

* support *.vc files alongside *.vc.json ([4e97d1e](https://github.com/Miragon/value-chain-modeler/commit/4e97d1ef2e325811bfe4173884d775a85daa0a0e))


### Bug Fixes

* open blank documents as an empty diagram; support *.vc; green logo arrow ([2c5679d](https://github.com/Miragon/value-chain-modeler/commit/2c5679d937e9100735b8dcd829e4d0397e88e215))

## [0.1.0](https://github.com/Miragon/value-chain-modeler/compare/schema-model-v0.0.1...schema-model-v0.1.0) (2026-10-08)


### Features

* **schema-model:** value chain metamodel with validation and stable serialization ([767ac37](https://github.com/Miragon/value-chain-modeler/commit/767ac373bc56112b3e70da05f6755ea7ffd57d9e))
* value chain modeler — monorepo with renderer, webapp, VS Code extension, e2e and CI ([9983f71](https://github.com/Miragon/value-chain-modeler/commit/9983f710d333b5d8849f0ddc1066428b09311838))

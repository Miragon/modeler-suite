# Changelog

## [0.3.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.3.1...wardley-maps-ide-editor-v0.3.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.20.0 to 0.20.1

## [0.3.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.3.0...wardley-maps-ide-editor-v0.3.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.7...wardley-maps-ide-editor-v0.3.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with… methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, …).
* **wardley-maps:** MapResizeHandles.sizeForDrag of @miragon/wardley-renderer takes the delta as an object: sizeForDrag(start, axis, { dx, dy }, keys) instead of sizeForDrag(start, axis, dx, dy, keys).
* **wardley-maps:** @miragon/wardley-renderer no longer exports WARDLEY_NOTATION, blobToBase64, PLOT_MIN, PLOT_MAX, MAP_SIZE_PRESETS, normalizeMapSize, presetIdForSize or the types MapSize, MapSizePreset and MapSizePresetId: use wardleyNotation.id, new ExportedBlob(blob).base64() of @miragon/modeler-shell/vscode/webview, and import the map size API from @miragon/wardley-schema-model.

### Features

* **wardley-maps:** the map's shortcut table in the renderer's ./shortcuts entry ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))
* **wardley-maps:** the notation's descriptor in the DSL's ./notation entry ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))
* **wardley-maps:** the renderer's vendored tokens as package exports ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))


### Bug Fixes

* **wardley-maps:** the web app keeps a broken link with the shell's keepsBrokenLink ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))
* **wardley-maps:** WardleyModeling.setLink gives a shape made on the canvas a whole businessObject ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **wardley-maps:** a MapModel class around the map's data, in place of the transforms package ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))
* **wardley-maps:** only the modeling writes an element's properties, one method per intent ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))
* **wardley-maps:** remove the published API the new patterns replace ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))
* **wardley-maps:** sizeForDrag takes the drag's delta as one object ([1c84fe3](https://github.com/Miragon/modeler-suite/commit/1c84fe36177ec55a38d71fb72fc2f552d3c26368))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * @miragon/wardley-dsl bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.19.1 to 0.20.0
    * @miragon/wardley-schema-model bumped from 0.6.1 to 0.7.0

## [0.2.7](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.6...wardley-maps-ide-editor-v0.2.7) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/wardley-dsl bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-renderer bumped from 0.19.0 to 0.19.1

## [0.2.6](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.5...wardley-maps-ide-editor-v0.2.6) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.2.5](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.4...wardley-maps-ide-editor-v0.2.5) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.2.4](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.3...wardley-maps-ide-editor-v0.2.4) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/wardley-renderer bumped from 0.18.0 to 0.19.0

## [0.2.3](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.2...wardley-maps-ide-editor-v0.2.3) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.2.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.1...wardley-maps-ide-editor-v0.2.2) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.0...wardley-maps-ide-editor-v0.2.1) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.1.2...wardley-maps-ide-editor-v0.2.0) (2026-11-11)


### Features

* **wardley-maps:** add an explore mode ([#616](https://github.com/Miragon/modeler-suite/issues/616)) ([a8d2e1a](https://github.com/Miragon/modeler-suite/commit/a8d2e1acfd9fbf79d01e4901b4f7178f03fed096))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.17.0 to 0.18.0

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.1.1...wardley-maps-ide-editor-v0.1.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.1.0...wardley-maps-ide-editor-v0.1.1) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.16.1 to 0.17.0

## 0.1.0 (2026-11-05)


### Features

* **wardley-maps:** open Wardley maps in Orca ([#548](https://github.com/Miragon/modeler-suite/issues/548)) ([646ef3d](https://github.com/Miragon/modeler-suite/commit/646ef3d4c22f00f7b9337fc2ba5d5de77052f8ad)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-dsl bumped from 0.9.0 to 0.10.0
    * @miragon/wardley-renderer bumped from 0.16.0 to 0.16.1

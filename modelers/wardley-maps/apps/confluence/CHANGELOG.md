# Changelog

## [0.2.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-confluence-v0.2.1...wardley-maps-confluence-v0.2.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.20.0 to 0.20.1
    * wardley-maps-ide-editor bumped from 0.3.1 to 0.3.2

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-confluence-v0.2.0...wardley-maps-confluence-v0.2.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-confluence bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * wardley-maps-ide-editor bumped from 0.3.0 to 0.3.1

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-confluence-v0.1.0...wardley-maps-confluence-v0.2.0) (2026-12-22)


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
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * @miragon/wardley-dsl bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.19.1 to 0.20.0
    * wardley-maps-ide-editor bumped from 0.2.7 to 0.3.0

## 0.1.0 (2026-12-19)


### Features

* **wardley-maps:** bring Wardley Maps to Confluence ([#730](https://github.com/Miragon/modeler-suite/issues/730)) ([5b95f9a](https://github.com/Miragon/modeler-suite/commit/5b95f9ac73715393267e766a4ba39a806897344e)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Bug Fixes

* **wardley-maps:** open a relative link in Confluence as the space's map of that name ([#747](https://github.com/Miragon/modeler-suite/issues/747)) ([2673f29](https://github.com/Miragon/modeler-suite/commit/2673f2933cdbdf6d9e32d1880ac28986bb2ba8a7)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-confluence bumped from 0.0.0 to 0.1.0
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/wardley-dsl bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-renderer bumped from 0.19.0 to 0.19.1
    * wardley-maps-ide-editor bumped from 0.2.6 to 0.2.7

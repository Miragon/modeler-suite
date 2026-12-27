# Changelog

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.11.0...wardley-dsl-v0.12.0) (2026-12-22)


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
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/wardley-schema-model bumped from 0.6.1 to 0.7.0

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.10.0...wardley-dsl-v0.11.0) (2026-12-19)


### Features

* newModelText for every modeler ([#758](https://github.com/Miragon/modeler-suite/issues/758)) ([a4adc98](https://github.com/Miragon/modeler-suite/commit/a4adc98bb2387022ad45f632b72e5f6ce3b2c12f))
* **wardley-maps:** codes on parse diagnostics and the source map exported ([#756](https://github.com/Miragon/modeler-suite/issues/756)) ([ce515db](https://github.com/Miragon/modeler-suite/commit/ce515db582cb371a0e12f164ea933baeb0d893e9))

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.9.0...wardley-dsl-v0.10.0) (2026-11-05)


### Features

* **wardley-maps:** open Wardley maps in Orca ([#548](https://github.com/Miragon/modeler-suite/issues/548)) ([646ef3d](https://github.com/Miragon/modeler-suite/commit/646ef3d4c22f00f7b9337fc2ba5d5de77052f8ad)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.8.1...wardley-dsl-v0.9.0) (2026-11-03)


### Features

* **wardley-maps:** mark linked elements and warn about broken map links ([#535](https://github.com/Miragon/modeler-suite/issues/535)) ([ad760b7](https://github.com/Miragon/modeler-suite/commit/ad760b78587d8771c0625a94b833f1799f92083e))
* **wardley-maps:** update map links when a map is renamed or moved ([ad760b7](https://github.com/Miragon/modeler-suite/commit/ad760b78587d8771c0625a94b833f1799f92083e))

## [0.8.1](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.8.0...wardley-dsl-v0.8.1) (2026-10-30)


### Bug Fixes

* **wardley-maps:** draw multi-line names clear of pipeline edges and save a typed backslash-n as text ([#307](https://github.com/Miragon/modeler-suite/issues/307)) ([15bd9cb](https://github.com/Miragon/modeler-suite/commit/15bd9cb66d887691d53db6357cb31555d9f1354c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-schema-model bumped from 0.6.0 to 0.6.1

## [0.8.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.7.1...wardley-dsl-v0.8.0) (2026-10-28)


### Features

* **wardley-maps:** break a label's line with Shift+Enter ([#253](https://github.com/Miragon/modeler-suite/issues/253)) ([8314e7c](https://github.com/Miragon/modeler-suite/commit/8314e7ce6283151ead8d697f7c1f0e0b84354339))

## [0.7.1](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.7.0...wardley-dsl-v0.7.1) (2026-10-25)


### Bug Fixes

* **wardley-maps:** write diagnostics, toasts and tooltips without em dashes ([#149](https://github.com/Miragon/modeler-suite/issues/149)) ([9ca9a2c](https://github.com/Miragon/modeler-suite/commit/9ca9a2c9671fa4039e3bae89d7e76289af7b8f17))

## [0.7.0](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.6.0...dsl-v0.7.0) (2026-10-20)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code and the web app ([#134](https://github.com/Miragon/wardley-maps-modeler/issues/134)) ([4510c7a](https://github.com/Miragon/wardley-maps-modeler/commit/4510c7a629be826fa27ad563ff49700e4121a1f9))

## [0.6.0](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.3...dsl-v0.6.0) (2026-10-17)


### Features

* UX overhaul of the modeler and undoable, DSL-safe map resizing ([#131](https://github.com/Miragon/wardley-maps-modeler/issues/131)) ([4416f8f](https://github.com/Miragon/wardley-maps-modeler/commit/4416f8f8840b90f1b17ce5692b8496364b4e3dcb))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-schema-model bumped from 0.5.1 to 0.6.0

## [0.5.3](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.2...dsl-v0.5.3) (2026-10-08)


### Bug Fixes

* **dsl:** never throw, keep round-trips stable and report what the parser drops ([#121](https://github.com/Miragon/wardley-maps-modeler/issues/121)) ([dbf52c2](https://github.com/Miragon/wardley-maps-modeler/commit/dbf52c281eb38a2747032ed175833f1e9a827acb))

## [0.5.2](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.1...dsl-v0.5.2) (2026-09-22)


### Bug Fixes

* **deps:** declare consumer-shared runtime libs as ranged peer dependencies ([#113](https://github.com/Miragon/wardley-maps-modeler/issues/113)) ([322523c](https://github.com/Miragon/wardley-maps-modeler/commit/322523ccf57cd3e8f4d4d235ee216400f3379ff1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-schema-model bumped from 0.5.0 to 0.5.1

## [0.5.1](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.0...dsl-v0.5.1) (2026-08-06)


### Bug Fixes

* **renderer:** single anchor for eponymous component + pipeline pairs ([#40](https://github.com/Miragon/wardley-maps-modeler/issues/40)) ([ae44a9f](https://github.com/Miragon/wardley-maps-modeler/commit/ae44a9fceb453ac668ed8449e442ab8a8491ddd1))

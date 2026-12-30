# Changelog

## [0.5.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.5.1...wardley-maps-orca-v0.5.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * wardley-maps-ide-editor bumped from 0.3.1 to 0.3.2

## [0.5.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.5.0...wardley-maps-orca-v0.5.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * wardley-maps-ide-editor bumped from 0.3.0 to 0.3.1

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.9...wardley-maps-orca-v0.5.0) (2026-12-22)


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
    * wardley-maps-ide-editor bumped from 0.2.7 to 0.3.0

## [0.4.9](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.8...wardley-maps-orca-v0.4.9) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/wardley-renderer bumped from 0.19.0 to 0.19.1
    * wardley-maps-ide-editor bumped from 0.2.6 to 0.2.7

## [0.4.8](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.7...wardley-maps-orca-v0.4.8) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * wardley-maps-ide-editor bumped from 0.2.5 to 0.2.6

## [0.4.7](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.6...wardley-maps-orca-v0.4.7) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * wardley-maps-ide-editor bumped from 0.2.4 to 0.2.5

## [0.4.6](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.5...wardley-maps-orca-v0.4.6) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/wardley-renderer bumped from 0.18.0 to 0.19.0
    * wardley-maps-ide-editor bumped from 0.2.3 to 0.2.4

## [0.4.5](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.4...wardley-maps-orca-v0.4.5) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * wardley-maps-ide-editor bumped from 0.2.2 to 0.2.3

## [0.4.4](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.3...wardley-maps-orca-v0.4.4) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * wardley-maps-ide-editor bumped from 0.2.1 to 0.2.2

## [0.4.3](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.2...wardley-maps-orca-v0.4.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * wardley-maps-ide-editor bumped from 0.2.0 to 0.2.1

## [0.4.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.1...wardley-maps-orca-v0.4.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.17.0 to 0.18.0
    * wardley-maps-ide-editor bumped from 0.1.2 to 0.2.0

## [0.4.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.0...wardley-maps-orca-v0.4.1) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * wardley-maps-ide-editor bumped from 0.1.1 to 0.1.2

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.3.0...wardley-maps-orca-v0.4.0) (2026-11-09)


### ⚠ BREAKING CHANGES

* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580))

### Features

* open each modeler's example from Orca's Try it button and + menu ([#608](https://github.com/Miragon/modeler-suite/issues/608)) ([26aa275](https://github.com/Miragon/modeler-suite/commit/26aa2758376744a1c3d8544ea640bbd823f3f508))
* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580)) ([c4bc3be](https://github.com/Miragon/modeler-suite/commit/c4bc3be7b506381b08047fd0460e1336cf1a5fec)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.16.1 to 0.17.0
    * wardley-maps-ide-editor bumped from 0.1.0 to 0.1.1

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.2.0...wardley-maps-orca-v0.3.0) (2026-11-07)


### Features

* show two features of each modeler on its Orca page ([#589](https://github.com/Miragon/modeler-suite/issues/589)) ([3a6f05b](https://github.com/Miragon/modeler-suite/commit/3a6f05bec6c99253e1fd2814a8d3984a7fe989be)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.1.3...wardley-maps-orca-v0.2.0) (2026-11-07)


### Features

* **wardley-maps:** show a cover and screenshots in Orca's plugin directory ([#582](https://github.com/Miragon/modeler-suite/issues/582)) ([746feb5](https://github.com/Miragon/modeler-suite/commit/746feb5f3c9fc99c5efad5a2b79530f159077c27)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)


### Bug Fixes

* bundle Geist in the Orca plugins again now that Orca's directory accepts web fonts ([#587](https://github.com/Miragon/modeler-suite/issues/587)) ([85c4fd5](https://github.com/Miragon/modeler-suite/commit/85c4fd5d165a9a63b574de9d584f7e8593c83977))

## [0.1.3](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.1.2...wardley-maps-orca-v0.1.3) (2026-11-07)


### Bug Fixes

* bundle only zod's English messages in the Orca plugins ([#571](https://github.com/Miragon/modeler-suite/issues/571)) ([dbe0258](https://github.com/Miragon/modeler-suite/commit/dbe0258ee6e80897af3b637ca87b22ca4849217a))

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.1.1...wardley-maps-orca-v0.1.2) (2026-11-07)


### Bug Fixes

* ship the Orca plugins without sourcemaps ([#565](https://github.com/Miragon/modeler-suite/issues/565)) ([32241a3](https://github.com/Miragon/modeler-suite/commit/32241a33cc36a13ec7720719cb5eaec7b425d0fb)), closes [#563](https://github.com/Miragon/modeler-suite/issues/563)

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.1.0...wardley-maps-orca-v0.1.1) (2026-11-05)


### Bug Fixes

* ship the Orca plugins without web fonts so Orca's plugin directory lists them ([#559](https://github.com/Miragon/modeler-suite/issues/559)) ([b4047c1](https://github.com/Miragon/modeler-suite/commit/b4047c15c207848eea5ac5bd699413e0ba2e07f7)), closes [#557](https://github.com/Miragon/modeler-suite/issues/557)

## 0.1.0 (2026-11-05)


### Features

* **wardley-maps:** open Wardley maps in Orca ([#548](https://github.com/Miragon/modeler-suite/issues/548)) ([646ef3d](https://github.com/Miragon/modeler-suite/commit/646ef3d4c22f00f7b9337fc2ba5d5de77052f8ad)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-renderer bumped from 0.16.0 to 0.16.1
    * wardley-maps-ide-editor bumped from 0.0.0 to 0.1.0

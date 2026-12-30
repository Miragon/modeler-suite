# Changelog

## [0.18.2](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.18.1...wardley-webapp-v0.18.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.20.0 to 0.20.1

## [0.18.1](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.18.0...wardley-webapp-v0.18.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.18.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.17.2...wardley-webapp-v0.18.0) (2026-12-22)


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

## [0.17.2](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.17.1...wardley-webapp-v0.17.2) (2026-12-19)


### Bug Fixes

* refuse share links that inflate past five mebibytes ([#743](https://github.com/Miragon/modeler-suite/issues/743)) ([80321bc](https://github.com/Miragon/modeler-suite/commit/80321bcc730c8da41df55da1d65288b395a1aa0d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/wardley-dsl bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-renderer bumped from 0.19.0 to 0.19.1

## [0.17.1](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.17.0...wardley-webapp-v0.17.1) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.17.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.16.4...wardley-webapp-v0.17.0) (2026-12-08)


### Features

* **shell:** generate web app head metadata from a modeler listing ([#694](https://github.com/Miragon/modeler-suite/issues/694)) ([f94bb20](https://github.com/Miragon/modeler-suite/commit/f94bb2039e9d502e5399d10f4b63118650a82042)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)
* **shell:** prerender the start screen into the web app html ([#697](https://github.com/Miragon/modeler-suite/issues/697)) ([776ac01](https://github.com/Miragon/modeler-suite/commit/776ac013a0c672e00105a877423c7559e677ff58))


### Bug Fixes

* serve real 404s and head metadata in the web apps ([#692](https://github.com/Miragon/modeler-suite/issues/692)) ([3700472](https://github.com/Miragon/modeler-suite/commit/3700472288a92aa26a50e1676dfa715963eaeee4)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.16.4](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.16.3...wardley-webapp-v0.16.4) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/wardley-renderer bumped from 0.18.0 to 0.19.0

## [0.16.3](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.16.2...wardley-webapp-v0.16.3) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.16.2](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.16.1...wardley-webapp-v0.16.2) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.16.1](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.16.0...wardley-webapp-v0.16.1) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.16.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.15.2...wardley-webapp-v0.16.0) (2026-11-11)


### Features

* **wardley-maps:** add an explore mode ([#616](https://github.com/Miragon/modeler-suite/issues/616)) ([a8d2e1a](https://github.com/Miragon/modeler-suite/commit/a8d2e1acfd9fbf79d01e4901b4f7178f03fed096))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.17.0 to 0.18.0

## [0.15.2](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.15.1...wardley-webapp-v0.15.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.15.1](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.15.0...wardley-webapp-v0.15.1) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.16.1 to 0.17.0

## [0.15.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.14.0...wardley-webapp-v0.15.0) (2026-11-05)


### Features

* **wardley-maps:** open Wardley maps in Orca ([#548](https://github.com/Miragon/modeler-suite/issues/548)) ([646ef3d](https://github.com/Miragon/modeler-suite/commit/646ef3d4c22f00f7b9337fc2ba5d5de77052f8ad)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-dsl bumped from 0.9.0 to 0.10.0
    * @miragon/wardley-renderer bumped from 0.16.0 to 0.16.1

## [0.14.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.13.1...wardley-webapp-v0.14.0) (2026-11-03)


### Features

* **shell:** let a VS Code smoke run write more workspace files and run a modeler's own step ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))
* **wardley-maps:** follow links to maps relative to the current map ([#531](https://github.com/Miragon/modeler-suite/issues/531)) ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))
* **wardley-maps:** link to another map of the workspace with Link to map… in VS Code ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))


### Bug Fixes

* **wardley-maps:** open http(s) and mailto links from the VS Code extension ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0
    * @miragon/wardley-dsl bumped from 0.8.1 to 0.9.0
    * @miragon/wardley-renderer bumped from 0.15.0 to 0.16.0

## [0.13.1](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.13.0...wardley-webapp-v0.13.1) (2026-10-30)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0
    * @miragon/wardley-renderer bumped from 0.14.0 to 0.15.0

## [0.13.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.12.2...wardley-webapp-v0.13.0) (2026-10-30)


### Features

* **shell:** share the VS Code document plumbing, starting with Wardley Maps ([#282](https://github.com/Miragon/modeler-suite/issues/282)) ([3caa9f3](https://github.com/Miragon/modeler-suite/commit/3caa9f38aab296027722c36f1e27e0602f1f320d))
* **wardley-maps:** deprecate createShortcutsDialog and svgToPng of @miragon/wardley-renderer, removed in wardley-renderer 0.15.0 ([#258](https://github.com/Miragon/modeler-suite/issues/258)) ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))
* **wardley-maps:** export a PNG on the plot's white with Geist embedded, and warn when its labels fall back to a system font ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))
* **wardley-maps:** implement the contract's interaction and appearance surfaces ([#276](https://github.com/Miragon/modeler-suite/issues/276)) ([42a5258](https://github.com/Miragon/modeler-suite/commit/42a5258cc70b95d394b8cd8f968b04989e691468))
* **wardley-maps:** use the shell's shortcuts dialog and PNG export ([#271](https://github.com/Miragon/modeler-suite/issues/271)) ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))


### Bug Fixes

* **wardley-maps:** let an import from the change listener of a drop wait until the drop has ended ([42a5258](https://github.com/Miragon/modeler-suite/commit/42a5258cc70b95d394b8cd8f968b04989e691468))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0
    * @miragon/wardley-dsl bumped from 0.8.0 to 0.8.1
    * @miragon/wardley-renderer bumped from 0.13.0 to 0.14.0
    * @miragon/wardley-schema-model bumped from 0.6.0 to 0.6.1

## [0.12.2](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.12.1...wardley-webapp-v0.12.2) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0
    * @miragon/wardley-dsl bumped from 0.7.1 to 0.8.0
    * @miragon/wardley-renderer bumped from 0.12.0 to 0.13.0

## [0.12.1](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.12.0...wardley-webapp-v0.12.1) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.11.0 to 0.12.0

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.11.1...wardley-webapp-v0.12.0) (2026-10-25)


### Features

* **shell:** treat EditContext and Monaco editors as text fields ([#137](https://github.com/Miragon/modeler-suite/issues/137)) ([ebacfca](https://github.com/Miragon/modeler-suite/commit/ebacfcacbadb6359d6acb2401486a6e9a8da5669))


### Bug Fixes

* **wardley-maps:** write diagnostics, toasts and tooltips without em dashes ([#149](https://github.com/Miragon/modeler-suite/issues/149)) ([9ca9a2c](https://github.com/Miragon/modeler-suite/commit/9ca9a2c9671fa4039e3bae89d7e76289af7b8f17))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0
    * @miragon/wardley-dsl bumped from 0.7.0 to 0.7.1
    * @miragon/wardley-renderer bumped from 0.10.0 to 0.11.0

## [0.11.1](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.11.0...webapp-v0.11.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1 ([#161](https://github.com/Miragon/wardley-maps-modeler/issues/161)) ([e514218](https://github.com/Miragon/wardley-maps-modeler/commit/e514218f7c7a7342d50dccd7ae573ed2d1a12e54))

## [0.11.0](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.10.2...webapp-v0.11.0) (2026-10-23)


### Features

* **renderer:** report content bounds (contract 1.3) and show the "?" chip on Keyboard shortcuts… ([#159](https://github.com/Miragon/wardley-maps-modeler/issues/159)) ([6d633cb](https://github.com/Miragon/wardley-maps-modeler/commit/6d633cb314a24a7911cd1b798f7669334aed4d48))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.9.1 to 0.10.0

## [0.10.2](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.10.1...webapp-v0.10.2) (2026-10-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.9.0 to 0.9.1

## [0.10.1](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.10.0...webapp-v0.10.1) (2026-10-21)


### Bug Fixes

* leave the pipeline out of the Tea Shop example ([#145](https://github.com/Miragon/wardley-maps-modeler/issues/145)) ([3074c12](https://github.com/Miragon/wardley-maps-modeler/commit/3074c129cdbb3afe9727a08c0545c0d7bf6a939e))

## [0.10.0](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.9.0...webapp-v0.10.0) (2026-10-21)


### Features

* **renderer:** implement modeler-api contract 1.2 and the Design IQ follow-ups ([#142](https://github.com/Miragon/wardley-maps-modeler/issues/142)) ([1839416](https://github.com/Miragon/wardley-maps-modeler/commit/1839416e80fea54098564d3a26d1d05c85a34547))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.8.0 to 0.9.0

## [0.9.0](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.8.0...webapp-v0.9.0) (2026-10-20)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code and the web app ([#134](https://github.com/Miragon/wardley-maps-modeler/issues/134)) ([4510c7a](https://github.com/Miragon/wardley-maps-modeler/commit/4510c7a629be826fa27ad563ff49700e4121a1f9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.6.0 to 0.7.0
    * @miragon/wardley-renderer bumped from 0.7.0 to 0.8.0

## [0.8.0](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.7.0...webapp-v0.8.0) (2026-10-17)


### Features

* UX overhaul of the modeler and undoable, DSL-safe map resizing ([#131](https://github.com/Miragon/wardley-maps-modeler/issues/131)) ([4416f8f](https://github.com/Miragon/wardley-maps-modeler/commit/4416f8f8840b90f1b17ce5692b8496364b4e3dcb))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.3 to 0.6.0
    * @miragon/wardley-renderer bumped from 0.6.3 to 0.7.0
    * @miragon/wardley-schema-model bumped from 0.5.1 to 0.6.0

## [0.7.0](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.6.3...webapp-v0.7.0) (2026-10-08)


### Features

* use the Miragon modeler icon for app, favicon and VS Code file icons ([#128](https://github.com/Miragon/wardley-maps-modeler/issues/128)) ([afc7879](https://github.com/Miragon/wardley-maps-modeler/commit/afc7879eba8c1d27e660b78425e86f380d3c08bc))

## [0.6.3](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.6.2...webapp-v0.6.3) (2026-10-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.2 to 0.5.3
    * @miragon/wardley-renderer bumped from 0.6.2 to 0.6.3

## [0.6.2](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.6.1...webapp-v0.6.2) (2026-09-22)


### Bug Fixes

* **deps:** declare consumer-shared runtime libs as ranged peer dependencies ([#113](https://github.com/Miragon/wardley-maps-modeler/issues/113)) ([322523c](https://github.com/Miragon/wardley-maps-modeler/commit/322523ccf57cd3e8f4d4d235ee216400f3379ff1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.1 to 0.5.2
    * @miragon/wardley-renderer bumped from 0.6.1 to 0.6.2
    * @miragon/wardley-schema-model bumped from 0.5.0 to 0.5.1

## [0.6.1](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.6.0...webapp-v0.6.1) (2026-08-06)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.0 to 0.5.1
    * @miragon/wardley-renderer bumped from 0.6.0 to 0.6.1

## [0.6.0](https://github.com/Miragon/wardley-maps-modeler/compare/webapp-v0.5.0...webapp-v0.6.0) (2026-08-06)


### ⚠ BREAKING CHANGES

* drop embedded-image feature; add app tests, guardrails, per-module releases ([#90](https://github.com/Miragon/wardley-maps-modeler/issues/90))

### Features

* **webapp:** add GitHub repo link to footer ([#81](https://github.com/Miragon/wardley-maps-modeler/issues/81)) ([45805f4](https://github.com/Miragon/wardley-maps-modeler/commit/45805f42e85d28b86ac65c597c5cc6c1421d3132))


### Code Refactoring

* drop embedded-image feature; add app tests, guardrails, per-module releases ([#90](https://github.com/Miragon/wardley-maps-modeler/issues/90)) ([e1229a3](https://github.com/Miragon/wardley-maps-modeler/commit/e1229a3bdaba6f735d01dc2e6776f3f74b1b2c79))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.5.0 to 0.6.0

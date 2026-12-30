# Changelog

## [0.20.1](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.20.0...wardley-vscode-v0.20.1) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.20.0 to 0.20.1
    * wardley-maps-ide-editor bumped from 0.3.1 to 0.3.2

## [0.20.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.19.1...wardley-vscode-v0.20.0) (2026-12-28)


### Features

* **shell:** share designIQ co-writers' pointers in the diagram-js editors ([#763](https://github.com/Miragon/modeler-suite/issues/763)) ([0ddb337](https://github.com/Miragon/modeler-suite/commit/0ddb3374c255215f9152bb369886f765bc3504a7))
* **shell:** show designIQ co-writers' selections in the VS Code editors ([#762](https://github.com/Miragon/modeler-suite/issues/762)) ([69f4fff](https://github.com/Miragon/modeler-suite/commit/69f4fff58f5dc5d6190e9d10e3a3f17682a36164))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * wardley-maps-ide-editor bumped from 0.3.0 to 0.3.1

## [0.19.1](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.19.0...wardley-vscode-v0.19.1) (2026-12-22)


### Bug Fixes

* send the extensions' marketplace questions to GitHub issues ([#786](https://github.com/Miragon/modeler-suite/issues/786)) ([ba1777f](https://github.com/Miragon/modeler-suite/commit/ba1777fddc39f177b21fe7a9e003b560f6fe930c))

## [0.19.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.7...wardley-vscode-v0.19.0) (2026-12-22)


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
    * wardley-maps-ide-editor bumped from 0.2.7 to 0.3.0

## [0.18.7](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.6...wardley-vscode-v0.18.7) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * @miragon/wardley-dsl bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-renderer bumped from 0.19.0 to 0.19.1
    * wardley-maps-ide-editor bumped from 0.2.6 to 0.2.7

## [0.18.6](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.5...wardley-vscode-v0.18.6) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * wardley-maps-ide-editor bumped from 0.2.5 to 0.2.6

## [0.18.5](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.4...wardley-vscode-v0.18.5) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * wardley-maps-ide-editor bumped from 0.2.4 to 0.2.5

## [0.18.4](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.3...wardley-vscode-v0.18.4) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * @miragon/wardley-renderer bumped from 0.18.0 to 0.19.0
    * wardley-maps-ide-editor bumped from 0.2.3 to 0.2.4

## [0.18.3](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.2...wardley-vscode-v0.18.3) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * wardley-maps-ide-editor bumped from 0.2.2 to 0.2.3

## [0.18.2](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.1...wardley-vscode-v0.18.2) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * wardley-maps-ide-editor bumped from 0.2.1 to 0.2.2

## [0.18.1](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.0...wardley-vscode-v0.18.1) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * wardley-maps-ide-editor bumped from 0.2.0 to 0.2.1

## [0.18.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.17.2...wardley-vscode-v0.18.0) (2026-11-11)


### Features

* **wardley-maps:** add an explore mode ([#616](https://github.com/Miragon/modeler-suite/issues/616)) ([a8d2e1a](https://github.com/Miragon/modeler-suite/commit/a8d2e1acfd9fbf79d01e4901b4f7178f03fed096))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.17.0 to 0.18.0
    * wardley-maps-ide-editor bumped from 0.1.2 to 0.2.0

## [0.17.2](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.17.1...wardley-vscode-v0.17.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * wardley-maps-ide-editor bumped from 0.1.1 to 0.1.2

## [0.17.1](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.17.0...wardley-vscode-v0.17.1) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.16.1 to 0.17.0
    * wardley-maps-ide-editor bumped from 0.1.0 to 0.1.1

## [0.17.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.16.0...wardley-vscode-v0.17.0) (2026-11-05)


### Features

* **wardley-maps:** open Wardley maps in Orca ([#548](https://github.com/Miragon/modeler-suite/issues/548)) ([646ef3d](https://github.com/Miragon/modeler-suite/commit/646ef3d4c22f00f7b9337fc2ba5d5de77052f8ad)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * @miragon/wardley-dsl bumped from 0.9.0 to 0.10.0
    * @miragon/wardley-renderer bumped from 0.16.0 to 0.16.1
    * wardley-maps-ide-editor bumped from 0.0.0 to 0.1.0

## [0.16.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.15.0...wardley-vscode-v0.16.0) (2026-11-03)


### Features

* **shell:** let a VS Code smoke run write more workspace files and run a modeler's own step ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))
* **wardley-maps:** follow links to maps relative to the current map ([#531](https://github.com/Miragon/modeler-suite/issues/531)) ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))
* **wardley-maps:** link to another map of the workspace with Link to map… in VS Code ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))
* **wardley-maps:** mark linked elements and warn about broken map links ([#535](https://github.com/Miragon/modeler-suite/issues/535)) ([ad760b7](https://github.com/Miragon/modeler-suite/commit/ad760b78587d8771c0625a94b833f1799f92083e))
* **wardley-maps:** update map links when a map is renamed or moved ([ad760b7](https://github.com/Miragon/modeler-suite/commit/ad760b78587d8771c0625a94b833f1799f92083e))


### Bug Fixes

* **wardley-maps:** open http(s) and mailto links from the VS Code extension ([f59dc49](https://github.com/Miragon/modeler-suite/commit/f59dc49fe5ef8d65d41869b7bab2bb7bd0eca3aa))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0
    * @miragon/wardley-dsl bumped from 0.8.1 to 0.9.0
    * @miragon/wardley-renderer bumped from 0.15.0 to 0.16.0

## [0.15.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.14.0...wardley-vscode-v0.15.0) (2026-10-30)


### Features

* export images and create new diagrams from an example through the shared dialogs, and ask before replacing an existing file ([#503](https://github.com/Miragon/modeler-suite/issues/503)) ([f4f719c](https://github.com/Miragon/modeler-suite/commit/f4f719c581f21c79b0d1c8cdbb35bf98fa398f89))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0
    * @miragon/wardley-renderer bumped from 0.14.0 to 0.15.0

## [0.14.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.13.0...wardley-vscode-v0.14.0) (2026-10-30)


### Features

* **shell:** share the VS Code document plumbing, starting with Wardley Maps ([#282](https://github.com/Miragon/modeler-suite/issues/282)) ([3caa9f3](https://github.com/Miragon/modeler-suite/commit/3caa9f38aab296027722c36f1e27e0602f1f320d))
* **wardley-maps:** deprecate createShortcutsDialog and svgToPng of @miragon/wardley-renderer, removed in wardley-renderer 0.15.0 ([#258](https://github.com/Miragon/modeler-suite/issues/258)) ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))
* **wardley-maps:** export a PNG on the plot's white with Geist embedded, and warn when its labels fall back to a system font ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))
* **wardley-maps:** implement the contract's interaction and appearance surfaces ([#276](https://github.com/Miragon/modeler-suite/issues/276)) ([42a5258](https://github.com/Miragon/modeler-suite/commit/42a5258cc70b95d394b8cd8f968b04989e691468))
* **wardley-maps:** use the shell's shortcuts dialog and PNG export ([#271](https://github.com/Miragon/modeler-suite/issues/271)) ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))


### Bug Fixes

* open the source beside the diagram from the walkthrough, also after a reload ([#308](https://github.com/Miragon/modeler-suite/issues/308)) ([cc4db96](https://github.com/Miragon/modeler-suite/commit/cc4db96f54b2cd4df93e56fa6b28233cd8940d25))
* say what to do when an exported file can't be written, in every extension ([#295](https://github.com/Miragon/modeler-suite/issues/295)) ([a76a4fd](https://github.com/Miragon/modeler-suite/commit/a76a4fd536b8294ff238850da57f14113cceaa9f))
* **wardley-maps:** let an import from the change listener of a drop wait until the drop has ended ([42a5258](https://github.com/Miragon/modeler-suite/commit/42a5258cc70b95d394b8cd8f968b04989e691468))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0
    * @miragon/wardley-dsl bumped from 0.8.0 to 0.8.1
    * @miragon/wardley-renderer bumped from 0.13.0 to 0.14.0
    * @miragon/wardley-schema-model bumped from 0.6.0 to 0.6.1

## [0.13.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.12.0...wardley-vscode-v0.13.0) (2026-10-28)


### Features

* **wardley-maps:** break a label's line with Shift+Enter ([#253](https://github.com/Miragon/modeler-suite/issues/253)) ([8314e7c](https://github.com/Miragon/modeler-suite/commit/8314e7ce6283151ead8d697f7c1f0e0b84354339))


### Bug Fixes

* open the source to the side from the walkthrough in every extension ([#244](https://github.com/Miragon/modeler-suite/issues/244)) ([6325498](https://github.com/Miragon/modeler-suite/commit/632549862937500d1a73075711430959c09b5e39))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0
    * @miragon/wardley-dsl bumped from 0.7.1 to 0.8.0
    * @miragon/wardley-renderer bumped from 0.12.0 to 0.13.0

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.11.2...wardley-vscode-v0.12.0) (2026-10-28)


### Features

* add New … from Example to the New File menu of every extension ([#196](https://github.com/Miragon/modeler-suite/issues/196)) ([e1d5541](https://github.com/Miragon/modeler-suite/commit/e1d55415fbab56ce8e669406efab7a6ef677563d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.11.0 to 0.12.0

## [0.11.2](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.11.1...wardley-vscode-v0.11.2) (2026-10-25)


### Bug Fixes

* **wardley-maps:** deprecate MIRAGON.navy ([aa5f58f](https://github.com/Miragon/modeler-suite/commit/aa5f58f78bd4a357ea67a8b717e880630eaabf0c))
* **wardley-maps:** draw the context pad with Lucide icons ([#147](https://github.com/Miragon/modeler-suite/issues/147)) ([aa5f58f](https://github.com/Miragon/modeler-suite/commit/aa5f58f78bd4a357ea67a8b717e880630eaabf0c))
* **wardley-maps:** fill annotation markers with the plot white of every element ([aa5f58f](https://github.com/Miragon/modeler-suite/commit/aa5f58f78bd4a357ea67a8b717e880630eaabf0c))
* **wardley-maps:** write diagnostics, toasts and tooltips without em dashes ([#149](https://github.com/Miragon/modeler-suite/issues/149)) ([9ca9a2c](https://github.com/Miragon/modeler-suite/commit/9ca9a2c9671fa4039e3bae89d7e76289af7b8f17))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0
    * @miragon/wardley-dsl bumped from 0.7.0 to 0.7.1
    * @miragon/wardley-renderer bumped from 0.10.0 to 0.11.0

## [0.11.1](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.11.0...vscode-v0.11.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1 ([#161](https://github.com/Miragon/wardley-maps-modeler/issues/161)) ([e514218](https://github.com/Miragon/wardley-maps-modeler/commit/e514218f7c7a7342d50dccd7ae573ed2d1a12e54))

## [0.11.0](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.10.2...vscode-v0.11.0) (2026-10-23)


### Features

* **renderer:** report content bounds (contract 1.3) and show the "?" chip on Keyboard shortcuts… ([#159](https://github.com/Miragon/wardley-maps-modeler/issues/159)) ([6d633cb](https://github.com/Miragon/wardley-maps-modeler/commit/6d633cb314a24a7911cd1b798f7669334aed4d48))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.9.1 to 0.10.0

## [0.10.2](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.10.1...vscode-v0.10.2) (2026-10-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.9.0 to 0.9.1

## [0.10.1](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.10.0...vscode-v0.10.1) (2026-10-21)


### Bug Fixes

* leave the pipeline out of the Tea Shop example ([#145](https://github.com/Miragon/wardley-maps-modeler/issues/145)) ([3074c12](https://github.com/Miragon/wardley-maps-modeler/commit/3074c129cdbb3afe9727a08c0545c0d7bf6a939e))

## [0.10.0](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.9.0...vscode-v0.10.0) (2026-10-21)


### Features

* **renderer:** implement modeler-api contract 1.2 and the Design IQ follow-ups ([#142](https://github.com/Miragon/wardley-maps-modeler/issues/142)) ([1839416](https://github.com/Miragon/wardley-maps-modeler/commit/1839416e80fea54098564d3a26d1d05c85a34547))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.8.0 to 0.9.0

## [0.9.0](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.8.0...vscode-v0.9.0) (2026-10-20)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code and the web app ([#134](https://github.com/Miragon/wardley-maps-modeler/issues/134)) ([4510c7a](https://github.com/Miragon/wardley-maps-modeler/commit/4510c7a629be826fa27ad563ff49700e4121a1f9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.6.0 to 0.7.0
    * @miragon/wardley-renderer bumped from 0.7.0 to 0.8.0

## [0.8.0](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.7.0...vscode-v0.8.0) (2026-10-17)


### Features

* UX overhaul of the modeler and undoable, DSL-safe map resizing ([#131](https://github.com/Miragon/wardley-maps-modeler/issues/131)) ([4416f8f](https://github.com/Miragon/wardley-maps-modeler/commit/4416f8f8840b90f1b17ce5692b8496364b4e3dcb))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.3 to 0.6.0
    * @miragon/wardley-renderer bumped from 0.6.3 to 0.7.0
    * @miragon/wardley-schema-model bumped from 0.5.1 to 0.6.0

## [0.7.0](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.6.3...vscode-v0.7.0) (2026-10-08)


### Features

* use the Miragon modeler icon for app, favicon and VS Code file icons ([#128](https://github.com/Miragon/wardley-maps-modeler/issues/128)) ([afc7879](https://github.com/Miragon/wardley-maps-modeler/commit/afc7879eba8c1d27e660b78425e86f380d3c08bc))

## [0.6.3](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.6.2...vscode-v0.6.3) (2026-10-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.2 to 0.5.3
    * @miragon/wardley-renderer bumped from 0.6.2 to 0.6.3

## [0.6.2](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.6.1...vscode-v0.6.2) (2026-09-22)


### Bug Fixes

* **deps:** declare consumer-shared runtime libs as ranged peer dependencies ([#113](https://github.com/Miragon/wardley-maps-modeler/issues/113)) ([322523c](https://github.com/Miragon/wardley-maps-modeler/commit/322523ccf57cd3e8f4d4d235ee216400f3379ff1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.1 to 0.5.2
    * @miragon/wardley-renderer bumped from 0.6.1 to 0.6.2
    * @miragon/wardley-schema-model bumped from 0.5.0 to 0.5.1

## [0.6.1](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.6.0...vscode-v0.6.1) (2026-08-06)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.0 to 0.5.1
    * @miragon/wardley-renderer bumped from 0.6.0 to 0.6.1

## [0.6.0](https://github.com/Miragon/wardley-maps-modeler/compare/vscode-v0.5.0...vscode-v0.6.0) (2026-08-06)


### ⚠ BREAKING CHANGES

* drop embedded-image feature; add app tests, guardrails, per-module releases ([#90](https://github.com/Miragon/wardley-maps-modeler/issues/90))

### Code Refactoring

* drop embedded-image feature; add app tests, guardrails, per-module releases ([#90](https://github.com/Miragon/wardley-maps-modeler/issues/90)) ([e1229a3](https://github.com/Miragon/wardley-maps-modeler/commit/e1229a3bdaba6f735d01dc2e6776f3f74b1b2c79))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-renderer bumped from 0.5.0 to 0.6.0

# Changelog

## [0.20.1](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.20.0...wardley-renderer-v0.20.1) (2026-12-29)


### Bug Fixes

* use the standard folder layout in the modelers' skills ([#807](https://github.com/Miragon/modeler-suite/issues/807)) ([dcaab79](https://github.com/Miragon/modeler-suite/commit/dcaab79be823ad00be11142ff721258febca1f4f))

## [0.20.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.19.1...wardley-renderer-v0.20.0) (2026-12-22)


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
    * @miragon/modeler-diagram-js bumped from 0.0.0 to 0.1.0
    * @miragon/wardley-dsl bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-schema-model bumped from 0.6.1 to 0.7.0

## [0.19.1](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.19.0...wardley-renderer-v0.19.1) (2026-12-19)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 5 updates ([#685](https://github.com/Miragon/modeler-suite/issues/685)) ([9581962](https://github.com/Miragon/modeler-suite/commit/9581962ae5cccbf1a2f496583d1388b5c0e652a5))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.10.0 to 0.11.0

## [0.19.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.18.0...wardley-renderer-v0.19.0) (2026-11-20)


### ⚠ BREAKING CHANGES

* **api:** @miragon/modeler-api/conformance no longer exports apiVersionsCompatible; import it from @miragon/modeler-api. Hosts match on the major, so a host on modeler-api 1.x refuses every modeler built against 2.x until it moves its own pin to 2.x.

### Features

* **api:** add mergeItemsByOccurrence for lists without ids ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** name the merge kit's cases after their laws, M1 to M5 ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** stop re-exporting apiVersionsCompatible from /conformance ([#676](https://github.com/Miragon/modeler-suite/issues/676)) ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))


### Bug Fixes

* **api:** keep both sides' changes in a text too large for the line table ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** merge a large rewrite by its trivial cases ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** report a fresh viewer's non-finite view state as such, not as a throw of getViewState ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 1.7.0 to 2.0.0

## [0.18.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.17.0...wardley-renderer-v0.18.0) (2026-11-11)


### Features

* **wardley-maps:** add an explore mode ([#616](https://github.com/Miragon/modeler-suite/issues/616)) ([a8d2e1a](https://github.com/Miragon/modeler-suite/commit/a8d2e1acfd9fbf79d01e4901b4f7178f03fed096))

## [0.17.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.16.1...wardley-renderer-v0.17.0) (2026-11-09)


### Features

* **wardley-maps:** merge an outside write into a draft ([#574](https://github.com/Miragon/modeler-suite/issues/574)) ([3577bda](https://github.com/Miragon/modeler-suite/commit/3577bda2d29dd337d82cee3a9f01aa86f57028cd)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 1.6.0 to 1.7.0

## [0.16.1](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.16.0...wardley-renderer-v0.16.1) (2026-11-05)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.9.0 to 0.10.0

## [0.16.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.15.0...wardley-renderer-v0.16.0) (2026-11-03)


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
    * @miragon/wardley-dsl bumped from 0.8.1 to 0.9.0

## [0.15.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.14.0...wardley-renderer-v0.15.0) (2026-10-30)


### ⚠ BREAKING CHANGES

* **wardley-maps:** The Wardley renderer no longer exports `createShortcutsDialog` with its types `ShortcutsDialog` and `ShortcutsDialogChrome`, nor `svgToPng` with its type `SvgToPngOptions`, all deprecated since 0.14.0, and `assets/wardley.css` drops the dialog's `.wardley-shortcuts*` rules. Open the dialog with `shell.showShortcutsDialog(mapShortcuts(shell, options))` of `@miragon/modeler-shell`, or with its standalone `showShortcutsDialog(mapShortcuts(chrome, options), { container })` in a host without a mounted shell, and draw the PNG with `svgToPng(svg, { background: COLORS.plotBackground })` of `@miragon/modeler-shell/export`.

### Features

* **wardley-maps:** let a host lock the canvas at once and show the palette's read-only marks after a delay, as the modeler shell does ([652bbcb](https://github.com/Miragon/modeler-suite/commit/652bbcb6909d82d4e3c37c29b41b914b88fa0391))
* **wardley-maps:** remove the deprecated keyboard shortcuts dialog and PNG export of the renderer ([#467](https://github.com/Miragon/modeler-suite/issues/467)) ([77399d4](https://github.com/Miragon/modeler-suite/commit/77399d4465c29969652c07d9f66625abd81d067e))


### Bug Fixes

* **wardley-maps:** create nothing from the palette's keyboard while the map is read-only ([a63e5de](https://github.com/Miragon/modeler-suite/commit/a63e5de0baed875073a9b7daa62bb7386b8f4859))
* **wardley-maps:** keep the lasso's pressed state true in the palette without the shell, and mark the entries the read-only lock disables ([#474](https://github.com/Miragon/modeler-suite/issues/474)) ([a63e5de](https://github.com/Miragon/modeler-suite/commit/a63e5de0baed875073a9b7daa62bb7386b8f4859))
* **wardley-maps:** keep the note colours and the chosen colour visible in forced colours, and keep an armed tool when Escape closes a map popover ([#501](https://github.com/Miragon/modeler-suite/issues/501)) ([23f4f90](https://github.com/Miragon/modeler-suite/commit/23f4f90e88a0f5b39d7a945406b6206e5d0bd99e))
* **wardley-maps:** keep the palette tooltip on its entry, let a host delay the read-only marks, arm one tool at a time, and keep the focus ring of the chosen colour visible ([#492](https://github.com/Miragon/modeler-suite/issues/492)) ([652bbcb](https://github.com/Miragon/modeler-suite/commit/652bbcb6909d82d4e3c37c29b41b914b88fa0391))
* **wardley-maps:** keep the tooltip of the palette without the shell on its entry when the narrow palette scrolls sideways, and hide it once the entry has left the view ([652bbcb](https://github.com/Miragon/modeler-suite/commit/652bbcb6909d82d4e3c37c29b41b914b88fa0391))
* **wardley-maps:** put the armed draw tool down when the lasso is armed from its entry or with L, so one tool is armed and shown pressed, with or without the modeler shell, and save the line it holds when the lasso's entry is clicked or pressed with Enter or Space, as Escape does ([652bbcb](https://github.com/Miragon/modeler-suite/commit/652bbcb6909d82d4e3c37c29b41b914b88fa0391))
* **wardley-maps:** put the palette without the shell before the canvas, give it the guide's tooltip, glass and narrow layout, and keep a held line from a paste ([#453](https://github.com/Miragon/modeler-suite/issues/453)) ([b02d3d3](https://github.com/Miragon/modeler-suite/commit/b02d3d3d0668f3a692767715e7fa1e08efae9341))
* **wardley-maps:** show the keyboard focus on the chosen colour in a note's colour picker outside the ring that marks it ([652bbcb](https://github.com/Miragon/modeler-suite/commit/652bbcb6909d82d4e3c37c29b41b914b88fa0391))
* **wardley-maps:** show the lasso as pressed only while it is armed in the modeler shell's palette too, and put it down with Enter or Space ([a63e5de](https://github.com/Miragon/modeler-suite/commit/a63e5de0baed875073a9b7daa62bb7386b8f4859))

## [0.14.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.13.0...wardley-renderer-v0.14.0) (2026-10-30)


### Features

* **wardley-maps:** deprecate createShortcutsDialog and svgToPng of @miragon/wardley-renderer, removed in wardley-renderer 0.15.0 ([#258](https://github.com/Miragon/modeler-suite/issues/258)) ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))
* **wardley-maps:** export a PNG on the plot's white with Geist embedded, and warn when its labels fall back to a system font ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))
* **wardley-maps:** implement the contract's interaction and appearance surfaces ([#276](https://github.com/Miragon/modeler-suite/issues/276)) ([42a5258](https://github.com/Miragon/modeler-suite/commit/42a5258cc70b95d394b8cd8f968b04989e691468))
* **wardley-maps:** use the shell's shortcuts dialog and PNG export ([#271](https://github.com/Miragon/modeler-suite/issues/271)) ([596bca5](https://github.com/Miragon/modeler-suite/commit/596bca5364f700e5073bd14610b3ff4ce2d282ec))


### Bug Fixes

* **event-storming:** keep an undo or a redo made while a point of a drawing is dragged: the drag ends there without a change, and the release no longer writes the drawing back over it ([40961cd](https://github.com/Miragon/modeler-suite/commit/40961cd0c0830e2ac08c6aca9c0e4a01ce0ffac2))
* finish an import and keep the imported document when a host destroys the modeler from a listener the import triggers ([d962f54](https://github.com/Miragon/modeler-suite/commit/d962f54216c01f28639ec3253f3d7c580e22f728))
* keep a line being drawn when a key reaches the palette right after the host hid the canvas or made it inert ([#413](https://github.com/Miragon/modeler-suite/issues/413)) ([f5471e3](https://github.com/Miragon/modeler-suite/commit/f5471e3757c65576409a67613976ea05364c4e52))
* keep the arrow keys, the single-key tools, paste and duplicate from acting while a point of a drawing is dragged ([#391](https://github.com/Miragon/modeler-suite/issues/391)) ([40961cd](https://github.com/Miragon/modeler-suite/commit/40961cd0c0830e2ac08c6aca9c0e4a01ce0ffac2))
* leave a key to the page when the host hid the canvas, also before the browser moves the focus away ([#424](https://github.com/Miragon/modeler-suite/issues/424)) ([aa03583](https://github.com/Miragon/modeler-suite/commit/aa035831d1a388df4305c54aafc33b7f1641360e))
* leave a key to the page when the host hid the modeler, also in its context pads, editors and popovers ([#446](https://github.com/Miragon/modeler-suite/issues/446)) ([0c596f3](https://github.com/Miragon/modeler-suite/commit/0c596f3cd900af2cc3c07da7586e765e878235e0))
* leave a key to the page when the host made the canvas inert, also before the browser moves the focus away ([#390](https://github.com/Miragon/modeler-suite/issues/390)) ([694e9fd](https://github.com/Miragon/modeler-suite/commit/694e9fd8aff1eb562300343e4acf147f5a183340))
* let a host destroy the modeler from a listener that an import calls ([#443](https://github.com/Miragon/modeler-suite/issues/443)) ([ec807d3](https://github.com/Miragon/modeler-suite/commit/ec807d303d907c73fed9d50044be85719d7469d0))
* let a host destroy the modeler from any listener when the user drops, presses Escape or creates an element ([#396](https://github.com/Miragon/modeler-suite/issues/396)) ([572a753](https://github.com/Miragon/modeler-suite/commit/572a7537504999fee59a29f3251cc7f4d4a6f85e))
* let a host destroy the modeler from the selection listener that reveal() triggers ([#426](https://github.com/Miragon/modeler-suite/issues/426)) ([d962f54](https://github.com/Miragon/modeler-suite/commit/d962f54216c01f28639ec3253f3d7c580e22f728))
* let a host destroy the modeler from the selection listener when the user starts a drag ([#370](https://github.com/Miragon/modeler-suite/issues/370)) ([b2f03e7](https://github.com/Miragon/modeler-suite/commit/b2f03e7faeb01377cb246553c97067eeaaad49a9))
* let a host destroy the modeler while the pointer rests on a palette entry ([#414](https://github.com/Miragon/modeler-suite/issues/414)) ([94b9c89](https://github.com/Miragon/modeler-suite/commit/94b9c895d12fea430d96a89c7f7472f36df1812b))
* save the line being drawn with Space on the Draw entry, and in Wardley Maps keep a drawing selected when an undo, a redo or another command ends the drag of one of its points ([#442](https://github.com/Miragon/modeler-suite/issues/442)) ([5bf0daf](https://github.com/Miragon/modeler-suite/commit/5bf0dafd9340cddee9e40c1d235d27e78fd920b9))
* **wardley-maps:** draw multi-line names clear of pipeline edges and save a typed backslash-n as text ([#307](https://github.com/Miragon/modeler-suite/issues/307)) ([15bd9cb](https://github.com/Miragon/modeler-suite/commit/15bd9cb66d887691d53db6357cb31555d9f1354c))
* **wardley-maps:** end a point drag on any command, and let an import from the change listener wait for the edit ([#306](https://github.com/Miragon/modeler-suite/issues/306)) ([465d3c7](https://github.com/Miragon/modeler-suite/commit/465d3c7eed8bff1dbfc9b01d05efa827d599717d))
* **wardley-maps:** give the palette and its tooltip the guide's sizes, forced-colours rules and pressed state ([#441](https://github.com/Miragon/modeler-suite/issues/441)) ([5a6d257](https://github.com/Miragon/modeler-suite/commit/5a6d257b981b3399f36d2f23508b0ec505a93819))
* **wardley-maps:** keep a dragged evolve target or label out of the exported text until it is released ([#360](https://github.com/Miragon/modeler-suite/issues/360)) ([0dfae07](https://github.com/Miragon/modeler-suite/commit/0dfae07dd3690696519763f37df928b6c3858965))
* **wardley-maps:** keep IME composition in the link and flow editors, and show a focus ring on every inline editor ([#362](https://github.com/Miragon/modeler-suite/issues/362)) ([90275dc](https://github.com/Miragon/modeler-suite/commit/90275dc2675c19e4b4bfda900ff94849aa6e9d68))
* **wardley-maps:** keep the axis popover open while an input method composes, and show no shadows and 3px focus rings in high contrast ([#387](https://github.com/Miragon/modeler-suite/issues/387)) ([75a4f30](https://github.com/Miragon/modeler-suite/commit/75a4f30b789e457062c2a6764ce190c811d46886))
* **wardley-maps:** keep the palette's focus ring whole and visible, and keep the title dialog and single-key tools from acting on an input method's or a point drag's keys ([#421](https://github.com/Miragon/modeler-suite/issues/421)) ([8f311ba](https://github.com/Miragon/modeler-suite/commit/8f311ba9e8eec2700752aff9dbc9385d50b8ff3f))
* **wardley-maps:** let an import from the change listener of a drop wait until the drop has ended ([42a5258](https://github.com/Miragon/modeler-suite/commit/42a5258cc70b95d394b8cd8f968b04989e691468))
* **wardley-maps:** let an import wait until the user's action has finished ([#334](https://github.com/Miragon/modeler-suite/issues/334)) ([a64dd0e](https://github.com/Miragon/modeler-suite/commit/a64dd0ef9530171d142872265326ba2ffb91fd7e))
* **wardley-maps:** let Escape end the evolve and point drags, and keep other keys out of a line being drawn ([#354](https://github.com/Miragon/modeler-suite/issues/354)) ([9ad646b](https://github.com/Miragon/modeler-suite/commit/9ad646bd26db12449f7ed4f0782b2726509f78b3))
* **wardley-maps:** outline the palette tooltip in high contrast and leave other editors' tooltips alone ([#408](https://github.com/Miragon/modeler-suite/issues/408)) ([2fa7ac9](https://github.com/Miragon/modeler-suite/commit/2fa7ac949fe7fc33fb59a4ffa9b52af131ee9967))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 1.5.0 to 1.6.0
    * @miragon/wardley-dsl bumped from 0.8.0 to 0.8.1
    * @miragon/wardley-schema-model bumped from 0.6.0 to 0.6.1

## [0.13.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.12.0...wardley-renderer-v0.13.0) (2026-10-28)


### Features

* **wardley-maps:** break a label's line with Shift+Enter ([#253](https://github.com/Miragon/modeler-suite/issues/253)) ([8314e7c](https://github.com/Miragon/modeler-suite/commit/8314e7ce6283151ead8d697f7c1f0e0b84354339))


### Bug Fixes

* re-vendor cd-canvas.css of design guide 1.27.0 in the five renderers ([#255](https://github.com/Miragon/modeler-suite/issues/255)) ([9f412c0](https://github.com/Miragon/modeler-suite/commit/9f412c0018ba8ecc82838e4dac71bf09e2a20795))
* **wardley-maps:** survive an import during a drop and keep armed tools armed ([#245](https://github.com/Miragon/modeler-suite/issues/245)) ([8dbbc71](https://github.com/Miragon/modeler-suite/commit/8dbbc71a4e0c0235662708d34b550d05d252ad99))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 1.4.0 to 1.5.0
    * @miragon/wardley-dsl bumped from 0.7.1 to 0.8.0

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.11.0...wardley-renderer-v0.12.0) (2026-10-28)


### ⚠ BREAKING CHANGES

* **wardley-maps:** The viewers and both collaborative factories of the Wardley renderer no longer take the `freeRectInsets` option, deprecated since 0.9.0. Pass `freeArea: { insets }` instead, the option name of contract 1.2.
* **wardley-maps:** The viewers and both collaborative factories of the Wardley renderer no longer take the `keyboard: { undoRedo }` option, deprecated since 0.9.0. Pass `undoRedoKeys` instead.
* **wardley-maps:** The Wardley renderer no longer exports the 16 Material `ICON_*` chrome icons and `iconMarkup`, deprecated since 0.8.0. Take a host's chrome icons from the modeler shell instead: `ICONS` with its `iconMarkup` and `iconElement` (Lucide).
* **wardley-maps:** `MIRAGON` of the Wardley renderer no longer has the key `navy`, deprecated since 0.11.0. The design system has no navy surface (guide §3.1), so there is no replacement colour: draw dark surfaces from the design system's `--cd-ui-*` roles instead.

### Features

* **wardley-maps:** remove the deprecated keyboard undoRedo option of the renderer ([ecd79e7](https://github.com/Miragon/modeler-suite/commit/ecd79e750232d36163611590de600b39346be5f6))
* **wardley-maps:** remove the deprecated Material icon exports of the renderer ([ecd79e7](https://github.com/Miragon/modeler-suite/commit/ecd79e750232d36163611590de600b39346be5f6))
* **wardley-maps:** remove the deprecated MIRAGON.navy of the renderer ([ecd79e7](https://github.com/Miragon/modeler-suite/commit/ecd79e750232d36163611590de600b39346be5f6))
* **wardley-maps:** remove the deprecated renderer options, ICON_* exports and MIRAGON.navy ([#187](https://github.com/Miragon/modeler-suite/issues/187)) ([ecd79e7](https://github.com/Miragon/modeler-suite/commit/ecd79e750232d36163611590de600b39346be5f6))


### Bug Fixes

* **wardley-maps:** leave Enter and Escape on the host's controls while a draw tool is armed ([#188](https://github.com/Miragon/modeler-suite/issues/188)) ([f392f0c](https://github.com/Miragon/modeler-suite/commit/f392f0c5ea6ed4d29efce469a90599c00a79c7c6))

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.10.0...wardley-renderer-v0.11.0) (2026-10-25)


### ⚠ BREAKING CHANGES

* **wardley-maps:** Wardley Maps' canvas acts on keys only while its `<svg>` has the focus. Cmd/Ctrl+Z, Cmd/Ctrl+Y and the single-key tools C, U, N, P, L and A no longer act from a focused host button, and no key acts while the page itself (`<body>`) has the focus, for example before the first click on the canvas or after a click on page text. A host that hides the canvas without destroying it makes it `inert`.

### Bug Fixes

* **wardley-maps:** deprecate MIRAGON.navy ([aa5f58f](https://github.com/Miragon/modeler-suite/commit/aa5f58f78bd4a357ea67a8b717e880630eaabf0c))
* **wardley-maps:** draw the context pad with Lucide icons ([#147](https://github.com/Miragon/modeler-suite/issues/147)) ([aa5f58f](https://github.com/Miragon/modeler-suite/commit/aa5f58f78bd4a357ea67a8b717e880630eaabf0c))
* **wardley-maps:** fill annotation markers with the plot white of every element ([aa5f58f](https://github.com/Miragon/modeler-suite/commit/aa5f58f78bd4a357ea67a8b717e880630eaabf0c))
* **wardley-maps:** keep the caret in a link editor reopened by an import ([#121](https://github.com/Miragon/modeler-suite/issues/121)) ([5116b15](https://github.com/Miragon/modeler-suite/commit/5116b15738f23e8b6cec5d094e42d465710574bf))
* **wardley-maps:** take canvas keys only from the focused canvas ([#136](https://github.com/Miragon/modeler-suite/issues/136)) ([209a412](https://github.com/Miragon/modeler-suite/commit/209a412378d3e82f94f3040ae43abe90a8b17a1d))
* **wardley-maps:** write diagnostics, toasts and tooltips without em dashes ([#149](https://github.com/Miragon/modeler-suite/issues/149)) ([9ca9a2c](https://github.com/Miragon/modeler-suite/commit/9ca9a2c9671fa4039e3bae89d7e76289af7b8f17))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 1.3.0 to 1.4.0
    * @miragon/wardley-dsl bumped from 0.7.0 to 0.7.1

## [0.10.0](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.9.1...renderer-v0.10.0) (2026-10-23)


### Features

* **renderer:** report content bounds (contract 1.3) and show the "?" chip on Keyboard shortcuts… ([#159](https://github.com/Miragon/wardley-maps-modeler/issues/159)) ([6d633cb](https://github.com/Miragon/wardley-maps-modeler/commit/6d633cb314a24a7911cd1b798f7669334aed4d48))

## [0.9.1](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.9.0...renderer-v0.9.1) (2026-10-22)


### Bug Fixes

* **renderer:** accept didi 12 as a peer dependency ([#155](https://github.com/Miragon/wardley-maps-modeler/issues/155)) ([b6576e0](https://github.com/Miragon/wardley-maps-modeler/commit/b6576e0fd871288833eccd8cc42990285d53f9d8))

## [0.9.0](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.8.0...renderer-v0.9.0) (2026-10-21)


### Features

* **renderer:** implement modeler-api contract 1.2 and the Design IQ follow-ups ([#142](https://github.com/Miragon/wardley-maps-modeler/issues/142)) ([1839416](https://github.com/Miragon/wardley-maps-modeler/commit/1839416e80fea54098564d3a26d1d05c85a34547))

## [0.8.0](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.7.0...renderer-v0.8.0) (2026-10-20)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code and the web app ([#134](https://github.com/Miragon/wardley-maps-modeler/issues/134)) ([4510c7a](https://github.com/Miragon/wardley-maps-modeler/commit/4510c7a629be826fa27ad563ff49700e4121a1f9))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.6.0 to 0.7.0

## [0.7.0](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.6.3...renderer-v0.7.0) (2026-10-17)


### Features

* UX overhaul of the modeler and undoable, DSL-safe map resizing ([#131](https://github.com/Miragon/wardley-maps-modeler/issues/131)) ([4416f8f](https://github.com/Miragon/wardley-maps-modeler/commit/4416f8f8840b90f1b17ce5692b8496364b4e3dcb))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.3 to 0.6.0
    * @miragon/wardley-schema-model bumped from 0.5.1 to 0.6.0

## [0.6.3](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.6.2...renderer-v0.6.3) (2026-10-08)


### Bug Fixes

* **dsl:** never throw, keep round-trips stable and report what the parser drops ([#121](https://github.com/Miragon/wardley-maps-modeler/issues/121)) ([dbf52c2](https://github.com/Miragon/wardley-maps-modeler/commit/dbf52c281eb38a2747032ed175833f1e9a827acb))
* **renderer:** keep connection hit areas behind nodes and on the drawn line ([#127](https://github.com/Miragon/wardley-maps-modeler/issues/127)) ([e849899](https://github.com/Miragon/wardley-maps-modeler/commit/e84989939586e5703372847b200f7e5b4eb43ec6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.2 to 0.5.3

## [0.6.2](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.6.1...renderer-v0.6.2) (2026-09-22)


### Bug Fixes

* **deps:** declare consumer-shared runtime libs as ranged peer dependencies ([#113](https://github.com/Miragon/wardley-maps-modeler/issues/113)) ([322523c](https://github.com/Miragon/wardley-maps-modeler/commit/322523ccf57cd3e8f4d4d235ee216400f3379ff1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.1 to 0.5.2
    * @miragon/wardley-schema-model bumped from 0.5.0 to 0.5.1

## [0.6.1](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.6.0...renderer-v0.6.1) (2026-08-06)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-dsl bumped from 0.5.0 to 0.5.1

## [0.6.0](https://github.com/Miragon/wardley-maps-modeler/compare/renderer-v0.5.0...renderer-v0.6.0) (2026-08-06)


### ⚠ BREAKING CHANGES

* drop embedded-image feature; add app tests, guardrails, per-module releases ([#90](https://github.com/Miragon/wardley-maps-modeler/issues/90))

### Code Refactoring

* drop embedded-image feature; add app tests, guardrails, per-module releases ([#90](https://github.com/Miragon/wardley-maps-modeler/issues/90)) ([e1229a3](https://github.com/Miragon/wardley-maps-modeler/commit/e1229a3bdaba6f735d01dc2e6776f3f74b1b2c79))

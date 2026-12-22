:robot: I have created a release *beep* *boop*
---


<details><summary>board-files: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/board-files-v0.1.0...board-files-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
</details>

<details><summary>board-host: 0.4.0</summary>

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/board-host-v0.3.3...board-host-v0.4.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-files bumped from 0.1.0 to 0.2.0
    * @miragon/board-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
</details>

<details><summary>board-renderer: 0.4.0</summary>

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/board-renderer-v0.3.0...board-renderer-v0.4.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **deps:** bump lucide-react to 1.91.0 and @dagrejs/dagre to 3.1.5 ([#752](https://github.com/Miragon/modeler-suite/issues/752)) ([bf9ce5f](https://github.com/Miragon/modeler-suite/commit/bf9ce5fb8f36bd0691a87e4fbc08ed5190e4642c))


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-schema-model bumped from 0.3.0 to 0.4.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
</details>

<details><summary>board-schema-model: 0.4.0</summary>

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/board-schema-model-v0.3.0...board-schema-model-v0.4.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
</details>

<details><summary>board-webapp: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.4.2...board-webapp-v0.5.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-files bumped from 0.1.0 to 0.2.0
    * @miragon/board-host bumped from 0.3.3 to 0.4.0
    * @miragon/board-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/board-schema-model bumped from 0.3.0 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * board-ide-editor bumped from 0.2.5 to 0.3.0
    * board-suite-editors bumped from 0.3.3 to 0.4.0
</details>

<details><summary>business-model-canvas-dsl: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-dsl-v0.4.0...business-model-canvas-dsl-v0.5.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-schema-model bumped from 0.2.0 to 0.3.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
</details>

<details><summary>business-model-canvas-renderer: 0.4.0</summary>

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-renderer-v0.3.1...business-model-canvas-renderer-v0.4.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/business-model-canvas-schema-model bumped from 0.2.0 to 0.3.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/modeler-diagram-js bumped from 0.0.0 to 0.1.0
</details>

<details><summary>business-model-canvas-schema-model: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-schema-model-v0.2.0...business-model-canvas-schema-model-v0.3.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
</details>

<details><summary>business-model-canvas-webapp: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-webapp-v0.2.2...business-model-canvas-webapp-v0.3.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/business-model-canvas-renderer bumped from 0.3.1 to 0.4.0
    * @miragon/business-model-canvas-schema-model bumped from 0.2.0 to 0.3.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>c4-dsl: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/c4-dsl-v0.2.0...c4-dsl-v0.3.0) (2026-12-22)


###   BREAKING CHANGES

* **c4:** @miragon/c4-schema-model no longer exports viewCatalog, viewMembers, semanticDigest, childElements, hiddenScopeRelationships and endsWithChildren: use C4Workspace.of(workspace).catalog(), members(view), digest(), children(id), hiddenScopeRelationships(view) and endsWithChildren(relationship, view).
* **c4:** @miragon/c4-renderer no longer exports mergeC4Text. Use c4Notation.merge of @miragon/c4-dsl/notation.
* **c4:** @miragon/c4-dsl no longer exports applyEdit, planSmartDelete and deleteImpact; use C4Document.of(parse).applyEdit(edit, context), .planSmartDelete(view, ids, relationships) and .deleteImpact(ids, relationships).
* **c4:** @miragon/c4-renderer no longer exports deleteImpactIn, deleteImpactOf, deleteQuestion and reachesBeyondSelection; use modelDeletionIn(modeler, selection) or new ModelDeletion(input) with its impact, reachesBeyondSelection() and question().
* **c4:** @miragon/c4-renderer no longer exports showViewsDialog, showViewSettingsDialog and showWorkspaceSettingsDialog; open them through the diagram's c4Dialogs service (showViews(), showViewSettings(view), showWorkspaceSettings()).
* **c4:** @miragon/c4-renderer no longer exports NOTATION, commandKeyLabel (from . and ./shortcuts), showAddElementDialog, confirmDeleteFromModel, modelDeletionIn or buildScene: use c4Notation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), modeler.get("c4Dialogs").showAddElement() and .deleteFromModel(selection), and the c4Scene service (SceneService: of(view), ofParse(parse, view)).

### Features

* **c4:** a ./shortcuts entry of the renderer, the e2e suite on package names ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the edit notices' texts in the renderer, the extension's state closed ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the notation's descriptor in the DSL's ./notation entry ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the renderer's vendored tokens as package exports, the web app's state in instances ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Bug Fixes

* **c4:** a broken link at a fresh start stays in the web app's address bar ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the example's insertion trims a workspace's end in linear time ([fbc8ffb](https://github.com/Miragon/modeler-suite/commit/fbc8ffbfddc94b2f27b3473fe46c75aa4cc03364)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the web app's store takes the view from the change the shell hands it ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Code Refactoring

* **c4:** a C4Document around a parse carries the edit layer's operations ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** a C4Workspace class around the workspace's data ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** C4Workspace names an element and its kind, a ModelDeletion asks before a delete ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** remove the published API the new patterns replace ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the views and settings dialogs open as ViewDialogs and SettingsDialogs ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-schema-model bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
  * devDependencies
    * @miragon/c4-layout bumped from 0.1.1 to 0.2.0
</details>

<details><summary>c4-layout: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/c4-layout-v0.1.1...c4-layout-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **c4:** @miragon/c4-schema-model no longer exports viewCatalog, viewMembers, semanticDigest, childElements, hiddenScopeRelationships and endsWithChildren: use C4Workspace.of(workspace).catalog(), members(view), digest(), children(id), hiddenScopeRelationships(view) and endsWithChildren(relationship, view).
* **c4:** @miragon/c4-renderer no longer exports mergeC4Text. Use c4Notation.merge of @miragon/c4-dsl/notation.
* **c4:** @miragon/c4-dsl no longer exports applyEdit, planSmartDelete and deleteImpact; use C4Document.of(parse).applyEdit(edit, context), .planSmartDelete(view, ids, relationships) and .deleteImpact(ids, relationships).
* **c4:** @miragon/c4-renderer no longer exports deleteImpactIn, deleteImpactOf, deleteQuestion and reachesBeyondSelection; use modelDeletionIn(modeler, selection) or new ModelDeletion(input) with its impact, reachesBeyondSelection() and question().
* **c4:** @miragon/c4-renderer no longer exports showViewsDialog, showViewSettingsDialog and showWorkspaceSettingsDialog; open them through the diagram's c4Dialogs service (showViews(), showViewSettings(view), showWorkspaceSettings()).
* **c4:** @miragon/c4-renderer no longer exports NOTATION, commandKeyLabel (from . and ./shortcuts), showAddElementDialog, confirmDeleteFromModel, modelDeletionIn or buildScene: use c4Notation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), modeler.get("c4Dialogs").showAddElement() and .deleteFromModel(selection), and the c4Scene service (SceneService: of(view), ofParse(parse, view)).

### Features

* **c4:** a ./shortcuts entry of the renderer, the e2e suite on package names ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the edit notices' texts in the renderer, the extension's state closed ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the notation's descriptor in the DSL's ./notation entry ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the renderer's vendored tokens as package exports, the web app's state in instances ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Bug Fixes

* **c4:** a broken link at a fresh start stays in the web app's address bar ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the web app's store takes the view from the change the shell hands it ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **deps:** bump lucide-react to 1.91.0 and @dagrejs/dagre to 3.1.5 ([#752](https://github.com/Miragon/modeler-suite/issues/752)) ([bf9ce5f](https://github.com/Miragon/modeler-suite/commit/bf9ce5fb8f36bd0691a87e4fbc08ed5190e4642c))


### Code Refactoring

* **c4:** a C4Document around a parse carries the edit layer's operations ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** a C4Workspace class around the workspace's data ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** C4Workspace names an element and its kind, a ModelDeletion asks before a delete ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** remove the published API the new patterns replace ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the views and settings dialogs open as ViewDialogs and SettingsDialogs ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-schema-model bumped from 0.1.0 to 0.2.0
</details>

<details><summary>c4-renderer: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/c4-renderer-v0.2.3...c4-renderer-v0.3.0) (2026-12-22)


###   BREAKING CHANGES

* **c4:** @miragon/c4-schema-model no longer exports viewCatalog, viewMembers, semanticDigest, childElements, hiddenScopeRelationships and endsWithChildren: use C4Workspace.of(workspace).catalog(), members(view), digest(), children(id), hiddenScopeRelationships(view) and endsWithChildren(relationship, view).
* **c4:** @miragon/c4-renderer no longer exports mergeC4Text. Use c4Notation.merge of @miragon/c4-dsl/notation.
* **c4:** @miragon/c4-dsl no longer exports applyEdit, planSmartDelete and deleteImpact; use C4Document.of(parse).applyEdit(edit, context), .planSmartDelete(view, ids, relationships) and .deleteImpact(ids, relationships).
* **c4:** @miragon/c4-renderer no longer exports deleteImpactIn, deleteImpactOf, deleteQuestion and reachesBeyondSelection; use modelDeletionIn(modeler, selection) or new ModelDeletion(input) with its impact, reachesBeyondSelection() and question().
* **c4:** @miragon/c4-renderer no longer exports showViewsDialog, showViewSettingsDialog and showWorkspaceSettingsDialog; open them through the diagram's c4Dialogs service (showViews(), showViewSettings(view), showWorkspaceSettings()).
* **c4:** @miragon/c4-renderer no longer exports NOTATION, commandKeyLabel (from . and ./shortcuts), showAddElementDialog, confirmDeleteFromModel, modelDeletionIn or buildScene: use c4Notation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), modeler.get("c4Dialogs").showAddElement() and .deleteFromModel(selection), and the c4Scene service (SceneService: of(view), ofParse(parse, view)).

### Features

* **c4:** a ./shortcuts entry of the renderer, the e2e suite on package names ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the edit notices' texts in the renderer, the extension's state closed ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the notation's descriptor in the DSL's ./notation entry ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the renderer's vendored tokens as package exports, the web app's state in instances ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Bug Fixes

* **c4:** a broken link at a fresh start stays in the web app's address bar ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the web app's store takes the view from the change the shell hands it ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Code Refactoring

* **c4:** a C4Document around a parse carries the edit layer's operations ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** a C4Workspace class around the workspace's data ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** C4Workspace names an element and its kind, a ModelDeletion asks before a delete ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** remove the published API the new patterns replace ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the views and settings dialogs open as ViewDialogs and SettingsDialogs ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-dsl bumped from 0.2.0 to 0.3.0
    * @miragon/c4-layout bumped from 0.1.1 to 0.2.0
    * @miragon/c4-schema-model bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/modeler-diagram-js bumped from 0.0.0 to 0.1.0
</details>

<details><summary>c4-schema-model: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/c4-schema-model-v0.1.0...c4-schema-model-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **c4:** @miragon/c4-schema-model no longer exports viewCatalog, viewMembers, semanticDigest, childElements, hiddenScopeRelationships and endsWithChildren: use C4Workspace.of(workspace).catalog(), members(view), digest(), children(id), hiddenScopeRelationships(view) and endsWithChildren(relationship, view).
* **c4:** @miragon/c4-renderer no longer exports mergeC4Text. Use c4Notation.merge of @miragon/c4-dsl/notation.
* **c4:** @miragon/c4-dsl no longer exports applyEdit, planSmartDelete and deleteImpact; use C4Document.of(parse).applyEdit(edit, context), .planSmartDelete(view, ids, relationships) and .deleteImpact(ids, relationships).
* **c4:** @miragon/c4-renderer no longer exports deleteImpactIn, deleteImpactOf, deleteQuestion and reachesBeyondSelection; use modelDeletionIn(modeler, selection) or new ModelDeletion(input) with its impact, reachesBeyondSelection() and question().
* **c4:** @miragon/c4-renderer no longer exports showViewsDialog, showViewSettingsDialog and showWorkspaceSettingsDialog; open them through the diagram's c4Dialogs service (showViews(), showViewSettings(view), showWorkspaceSettings()).
* **c4:** @miragon/c4-renderer no longer exports NOTATION, commandKeyLabel (from . and ./shortcuts), showAddElementDialog, confirmDeleteFromModel, modelDeletionIn or buildScene: use c4Notation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), modeler.get("c4Dialogs").showAddElement() and .deleteFromModel(selection), and the c4Scene service (SceneService: of(view), ofParse(parse, view)).

### Features

* **c4:** a ./shortcuts entry of the renderer, the e2e suite on package names ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the edit notices' texts in the renderer, the extension's state closed ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the notation's descriptor in the DSL's ./notation entry ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the renderer's vendored tokens as package exports, the web app's state in instances ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Bug Fixes

* **c4:** a broken link at a fresh start stays in the web app's address bar ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the web app's store takes the view from the change the shell hands it ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Code Refactoring

* **c4:** a C4Document around a parse carries the edit layer's operations ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** a C4Workspace class around the workspace's data ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** C4Workspace names an element and its kind, a ModelDeletion asks before a delete ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** remove the published API the new patterns replace ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the views and settings dialogs open as ViewDialogs and SettingsDialogs ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
</details>

<details><summary>c4-webapp: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.2.2...c4-webapp-v0.3.0) (2026-12-22)


###   BREAKING CHANGES

* **c4:** @miragon/c4-schema-model no longer exports viewCatalog, viewMembers, semanticDigest, childElements, hiddenScopeRelationships and endsWithChildren: use C4Workspace.of(workspace).catalog(), members(view), digest(), children(id), hiddenScopeRelationships(view) and endsWithChildren(relationship, view).
* **c4:** @miragon/c4-renderer no longer exports mergeC4Text. Use c4Notation.merge of @miragon/c4-dsl/notation.
* **c4:** @miragon/c4-dsl no longer exports applyEdit, planSmartDelete and deleteImpact; use C4Document.of(parse).applyEdit(edit, context), .planSmartDelete(view, ids, relationships) and .deleteImpact(ids, relationships).
* **c4:** @miragon/c4-renderer no longer exports deleteImpactIn, deleteImpactOf, deleteQuestion and reachesBeyondSelection; use modelDeletionIn(modeler, selection) or new ModelDeletion(input) with its impact, reachesBeyondSelection() and question().
* **c4:** @miragon/c4-renderer no longer exports showViewsDialog, showViewSettingsDialog and showWorkspaceSettingsDialog; open them through the diagram's c4Dialogs service (showViews(), showViewSettings(view), showWorkspaceSettings()).
* **c4:** @miragon/c4-renderer no longer exports NOTATION, commandKeyLabel (from . and ./shortcuts), showAddElementDialog, confirmDeleteFromModel, modelDeletionIn or buildScene: use c4Notation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), modeler.get("c4Dialogs").showAddElement() and .deleteFromModel(selection), and the c4Scene service (SceneService: of(view), ofParse(parse, view)).

### Features

* **c4:** a ./shortcuts entry of the renderer, the e2e suite on package names ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the edit notices' texts in the renderer, the extension's state closed ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the notation's descriptor in the DSL's ./notation entry ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the renderer's vendored tokens as package exports, the web app's state in instances ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Bug Fixes

* **c4:** a broken link at a fresh start stays in the web app's address bar ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the web app's store takes the view from the change the shell hands it ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Code Refactoring

* **c4:** a C4Document around a parse carries the edit layer's operations ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** a C4Workspace class around the workspace's data ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** C4Workspace names an element and its kind, a ModelDeletion asks before a delete ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** remove the published API the new patterns replace ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the views and settings dialogs open as ViewDialogs and SettingsDialogs ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-dsl bumped from 0.2.0 to 0.3.0
    * @miragon/c4-renderer bumped from 0.2.3 to 0.3.0
    * @miragon/c4-schema-model bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>context-maps-cml: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/context-maps-cml-v0.1.9...context-maps-cml-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
</details>

<details><summary>context-maps-renderer: 0.11.0</summary>

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/context-maps-renderer-v0.10.2...context-maps-renderer-v0.11.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/modeler-diagram-js bumped from 0.0.0 to 0.1.0
</details>

<details><summary>context-maps-schema-model: 0.7.0</summary>

## [0.7.0](https://github.com/Miragon/modeler-suite/compare/context-maps-schema-model-v0.6.0...context-maps-schema-model-v0.7.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
</details>

<details><summary>context-maps-webapp: 0.11.0</summary>

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/context-maps-webapp-v0.10.2...context-maps-webapp-v0.11.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.9 to 0.2.0
    * @miragon/context-maps-renderer bumped from 0.10.2 to 0.11.0
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>event-storming-dsl: 0.6.0</summary>

## [0.6.0](https://github.com/Miragon/modeler-suite/compare/event-storming-dsl-v0.5.0...event-storming-dsl-v0.6.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-schema-model bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
</details>

<details><summary>event-storming-renderer: 0.12.0</summary>

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/event-storming-renderer-v0.11.1...event-storming-renderer-v0.12.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/event-storming-schema-model bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/modeler-diagram-js bumped from 0.0.0 to 0.1.0
</details>

<details><summary>event-storming-schema-model: 0.4.0</summary>

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/event-storming-schema-model-v0.3.1...event-storming-schema-model-v0.4.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
</details>

<details><summary>event-storming-webapp: 0.10.0</summary>

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/event-storming-webapp-v0.9.2...event-storming-webapp-v0.10.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/event-storming-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/event-storming-schema-model bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>modeler-api: 2.1.0</summary>

## [2.1.0](https://github.com/Miragon/modeler-suite/compare/modeler-api-v2.0.0...modeler-api-v2.1.0) (2026-12-22)


### Features

* **api:** a NotationDescriptor for the hosts without a canvas, with its conformance cases ([8d3d470](https://github.com/Miragon/modeler-suite/commit/8d3d470b7788344e165819cafdc394c17f1b854a))
* **api:** the range of a finding, where the parser knows it ([8d3d470](https://github.com/Miragon/modeler-suite/commit/8d3d470b7788344e165819cafdc394c17f1b854a))
* **api:** the themes a notation's canvas draws in, on its descriptor ([8d3d470](https://github.com/Miragon/modeler-suite/commit/8d3d470b7788344e165819cafdc394c17f1b854a))


### Bug Fixes

* **api:** the notation kit reads what an inserted example keeps through the model ([8d3d470](https://github.com/Miragon/modeler-suite/commit/8d3d470b7788344e165819cafdc394c17f1b854a))
* **api:** the notation merge case merges with a change on one side ([8d3d470](https://github.com/Miragon/modeler-suite/commit/8d3d470b7788344e165819cafdc394c17f1b854a))
</details>

<details><summary>modeler-confluence: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/modeler-confluence-v0.1.0...modeler-confluence-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **confluence:** @miragon/modeler-confluence's ConfluenceNotation is a class built with ConfluenceNotation.of({ moduleKey, notation, refusals? }) instead of an object of names, texts and functions, and the package no longer exports ModelOutline or OutlineSection; take them from @miragon/modeler-api.

### Code Refactoring

* **confluence:** Confluence reads each notation from its NotationDescriptor ([a23fff4](https://github.com/Miragon/modeler-suite/commit/a23fff496e39f8568ca4bf9e67795c5e0a76380b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>modeler-diagram-js: 0.1.0</summary>

## 0.1.0 (2026-12-22)


### Features

* **diagram-js:** the kit every diagram-js modeler shares ([#774](https://github.com/Miragon/modeler-suite/issues/774)) ([b270c1a](https://github.com/Miragon/modeler-suite/commit/b270c1a9ad4d9e7f9d79e31dac695fefa4e69257)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
</details>

<details><summary>modeler-operations: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/modeler-operations-v0.1.0...modeler-operations-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **operations:** the kit's free functions that took one subject are methods of their class now. within, overlaps, blocker, beside and sweep are methods of new Rectangle(rect); sweep takes its step, margin and limit as one SweepStride. connectRectangles is new RectanglesRoute(source, target).connect(ends, hints). parseOps(ops, grammar, operations) takes the engine's OpGrammar. In ./conformance, apply, contextOf, notationOf, targetOf and texts are methods of new KitRun(subject), and engineRun(engine, ctx) is new DirectEngineRun(engine, ctx).

### Code Refactoring

* **operations:** the kit on the suite's architecture rules, copied again from designIQ ([3acff84](https://github.com/Miragon/modeler-suite/commit/3acff846ee750f385dc11203ad8d8f4b12b713cc))
</details>

<details><summary>modeler-shell: 0.19.0</summary>

## [0.19.0](https://github.com/Miragon/modeler-suite/compare/modeler-shell-v0.18.0...modeler-shell-v0.19.0) (2026-12-22)


###   BREAKING CHANGES

* **shell:** webListingMarkup, webListingFiles, softwareApplication, listingImageUrl, robotsTxt, sitemapXml and webNotFoundPage are gone from @miragon/modeler-shell and ./core: use WebListingSite.of(listing).headMarkup(), .files(notFound), .softwareApplication(), .imageUrl(), .robotsTxt(), .sitemapXml() and .notFoundPage(options).
* **shell:** vsCodeStubSearch(requested, extra) of ./testing is vsCodeStubSearch({ requested, colorTheme, reduceMotion }).
* **shell:** createNewDocument is no longer exported from ./vscode/extension: register the command with registerNewDocumentCommand.
* **shell:** the option downloadName of startWebModeler (./web) is gone: give the canvas a downloadName(ending) instead.

### Features

* **shell:** a broken link may stay in the address under the start screen ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a modeler's whole web app in @miragon/modeler-shell/web ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a progress toast while a slow picture export runs ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a share link too long for the address bar ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a web canvas can keep Cmd/Ctrl+Z with nothing to undo ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a web canvas decides which problem rows reveal an element ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a web canvas fits clear of what it draws over its edge ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a web canvas names its downloads ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** a web finding's place without a line ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** an action after a refused copy of the share link, and the text for a link not made ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** an Import& entry with file types of its own in the web app ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** Cmd/Ctrl+S leaves the focus to a canvas that commits its own typing ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** EditorCommandTargets and ExportedBlob for every extension ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **shell:** import problems that go with their element ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** NotationDiagnostics checks the notation's open text documents ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** NotationDiagnostics lists information findings beside the notation's ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** NotationDiagnostics puts a code prefix before each finding's code ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** NotationDiagnostics takes the host's own findings beside the notation's ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** NotationDiagnostics, a notation's findings in VS Code's Problems view ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** page objects and test-page fixtures for the modelers' e2e suites ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** Share can copy the address with the page's query ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the address follows a burst of changes at a least interval ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the import toast's text learns how many problems are errors ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the last import's findings beside the live ones in the web app ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app keeps the view a canvas shows in its link, store and undo ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app names an opened file in a toast ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app opens a text the modeler kept itself ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app tells a refused link or kept document instead of failing ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app's download names from the modeler ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app's file keys can run before a canvas that keeps its keys ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app's store learns which change opened a link ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web app's tab title from the modeler ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))


### Bug Fixes

* **shell:** a broken link is reported over the kept document too ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the web entry exports WebDocumentChange ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))


### Code Refactoring

* **shell:** a canvas names its downloads, the app option goes ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** appearances and VS Code theme kinds as value objects ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** key presses and web listings as value objects ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
* **shell:** the webview state as a store, new documents only through their command ([0ed374a](https://github.com/Miragon/modeler-suite/commit/0ed374a35e5af5e6f3fed0b99e158ea180c121f6))
</details>

<details><summary>team-topologies: 0.26.0</summary>

## [0.26.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.25.0...team-topologies-v0.26.0) (2026-12-22)


###   BREAKING CHANGES

* **team-topologies:** the fields of TtDocument, its elements, the notation specs, DocumentIssue and ParseResult are readonly, and their arrays readonly arrays; code that changed a parsed document in place builds a new one instead.
* **team-topologies:** @miragon/team-topologies-renderer no longer exports mergeTeamTopologiesText. Use teamTopologiesNotation.merge of @miragon/team-topologies-schema-model/notation.
* **team-topologies:** TtModeling no longer has updateProperties. Use its methods per intent: updateLabel, setTeamType, setInteractionMode, setColors and setDescription.
* **team-topologies:** @miragon/team-topologies-renderer no longer exports TEAM_TOPOLOGIES_NOTATION, parseDocumentText, iconMarkup or the type IconMarkupOptions: use teamTopologiesNotation.id, Topology.parse(text).document of @miragon/team-topologies-schema-model, and iconMarkup of @miragon/modeler-shell for the exported ICON_* nodes.

### Features

* **team-topologies:** the apps and e2e suite through the packages' exports ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** the notation's descriptor in the schema model's ./notation entry ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))


### Bug Fixes

* **deps:** bump lucide-react to 1.91.0 and @dagrejs/dagre to 3.1.5 ([#752](https://github.com/Miragon/modeler-suite/issues/752)) ([bf9ce5f](https://github.com/Miragon/modeler-suite/commit/bf9ce5fb8f36bd0691a87e4fbc08ed5190e4642c))
* **team-topologies:** Confluence saves a diagram whose annotation only loses its connector ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** the title dialog's functions work taken off it again ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **team-topologies:** read-only schema data and a Topology class around it ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** remove the published API the new patterns replace ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** the renderer on @miragon/modeler-diagram-js ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>value-chain-renderer: 0.13.0</summary>

## [0.13.0](https://github.com/Miragon/modeler-suite/compare/value-chain-renderer-v0.12.0...value-chain-renderer-v0.13.0) (2026-12-22)


###   BREAKING CHANGES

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
    * @miragon/modeler-diagram-js bumped from 0.0.0 to 0.1.0
    * @miragon/value-chain-schema-model bumped from 0.8.0 to 0.9.0
</details>

<details><summary>value-chain-schema-model: 0.9.0</summary>

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/value-chain-schema-model-v0.8.0...value-chain-schema-model-v0.9.0) (2026-12-22)


###   BREAKING CHANGES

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
</details>

<details><summary>value-chain-webapp: 0.12.0</summary>

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/value-chain-webapp-v0.11.2...value-chain-webapp-v0.12.0) (2026-12-22)


###   BREAKING CHANGES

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
</details>

<details><summary>wardley-dsl: 0.12.0</summary>

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.11.0...wardley-dsl-v0.12.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>wardley-renderer: 0.20.0</summary>

## [0.20.0](https://github.com/Miragon/modeler-suite/compare/wardley-renderer-v0.19.1...wardley-renderer-v0.20.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>wardley-schema-model: 0.7.0</summary>

## [0.7.0](https://github.com/Miragon/modeler-suite/compare/wardley-schema-model-v0.6.1...wardley-schema-model-v0.7.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>wardley-webapp: 0.18.0</summary>

## [0.18.0](https://github.com/Miragon/modeler-suite/compare/wardley-webapp-v0.17.2...wardley-webapp-v0.18.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>board-ide-editor: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/board-ide-editor-v0.2.5...board-ide-editor-v0.3.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-files bumped from 0.1.0 to 0.2.0
    * @miragon/board-host bumped from 0.3.3 to 0.4.0
    * @miragon/board-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/board-schema-model bumped from 0.3.0 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>board-vscode: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/board-vscode-v0.4.4...board-vscode-v0.5.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-files bumped from 0.1.0 to 0.2.0
    * @miragon/board-host bumped from 0.3.3 to 0.4.0
    * @miragon/board-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/board-schema-model bumped from 0.3.0 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * board-ide-editor bumped from 0.2.5 to 0.3.0
    * board-suite-editors bumped from 0.3.3 to 0.4.0
</details>

<details><summary>board-editors: 0.4.0</summary>

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/board-editors-v0.3.3...board-editors-v0.4.0) (2026-12-22)


###   BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, &), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
* **board:** @miragon/board-renderer no longer exports NEW_NODE, the type Size, IMAGE_MAX_BYTES or boardText: use NEW_NODE and Size of @miragon/board-schema-model, IMAGE_LIMIT_BYTES, and BoardStore.textOf(doc) (or new BoardStore(doc).text()).

### Features

* **board:** the renderer's entry for tests, @miragon/board-renderer/testing ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the renderer's vendored tokens as package exports ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Bug Fixes

* **board:** the renderer's entry exports BoardLayout, nearestSide, ArrowEnd and Regroup again ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **deps:** bump moddle-xml to 13.0.0 with @miragon/bpmn-modeler 1.15.0 ([#754](https://github.com/Miragon/modeler-suite/issues/754)) ([9353a09](https://github.com/Miragon/modeler-suite/commit/9353a0973336e9de7b8d53c7342d0b82d1d2631b))


### Code Refactoring

* **board:** remove the published API the new patterns replace ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))
* **board:** the board store as a class with its gestures, and BoardLayout around a view ([9504294](https://github.com/Miragon/modeler-suite/commit/95042944835083ff6d82a4386de5d9e3d8498205))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.3.3 to 0.4.0
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/business-model-canvas-renderer bumped from 0.3.1 to 0.4.0
    * @miragon/c4-renderer bumped from 0.2.3 to 0.3.0
    * @miragon/context-maps-renderer bumped from 0.10.2 to 0.11.0
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/event-storming-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/value-chain-renderer bumped from 0.12.0 to 0.13.0
    * @miragon/value-chain-schema-model bumped from 0.8.0 to 0.9.0
    * @miragon/wardley-dsl bumped from 0.11.0 to 0.12.0
    * @miragon/wardley-renderer bumped from 0.19.1 to 0.20.0
    * @miragon/wardley-schema-model bumped from 0.6.1 to 0.7.0
</details>

<details><summary>business-model-canvas-confluence: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-confluence-v0.1.0...business-model-canvas-confluence-v0.2.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/business-model-canvas-renderer bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * business-model-canvas-ide-editor bumped from 0.1.7 to 0.2.0
</details>

<details><summary>business-model-canvas-ide-editor: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-ide-editor-v0.1.7...business-model-canvas-ide-editor-v0.2.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/business-model-canvas-renderer bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>business-model-canvas-vscode: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-vscode-v0.2.4...business-model-canvas-vscode-v0.3.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/business-model-canvas-renderer bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * business-model-canvas-ide-editor bumped from 0.1.7 to 0.2.0
</details>

<details><summary>business-model-canvas-orca: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/business-model-canvas-orca-v0.1.7...business-model-canvas-orca-v0.2.0) (2026-12-22)


### Features

* **business-model-canvas:** the notation's descriptor in the DSL's ./notation entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer exports its canvas mapping cd-canvas.css ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's menu and shortcut tables in a ./menu entry ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))
* **business-model-canvas:** the renderer's vendored tokens as package exports ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd))


### Bug Fixes

* **business-model-canvas:** a kept canvas the web app cannot read again warns as a lost draft ([95f298f](https://github.com/Miragon/modeler-suite/commit/95f298fbfb3788c606311bea98b894e2e18ab4fd)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/business-model-canvas-dsl bumped from 0.4.0 to 0.5.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * business-model-canvas-ide-editor bumped from 0.1.7 to 0.2.0
</details>

<details><summary>c4-vscode: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/c4-vscode-v0.1.11...c4-vscode-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **c4:** @miragon/c4-schema-model no longer exports viewCatalog, viewMembers, semanticDigest, childElements, hiddenScopeRelationships and endsWithChildren: use C4Workspace.of(workspace).catalog(), members(view), digest(), children(id), hiddenScopeRelationships(view) and endsWithChildren(relationship, view).
* **c4:** @miragon/c4-renderer no longer exports mergeC4Text. Use c4Notation.merge of @miragon/c4-dsl/notation.
* **c4:** @miragon/c4-dsl no longer exports applyEdit, planSmartDelete and deleteImpact; use C4Document.of(parse).applyEdit(edit, context), .planSmartDelete(view, ids, relationships) and .deleteImpact(ids, relationships).
* **c4:** @miragon/c4-renderer no longer exports deleteImpactIn, deleteImpactOf, deleteQuestion and reachesBeyondSelection; use modelDeletionIn(modeler, selection) or new ModelDeletion(input) with its impact, reachesBeyondSelection() and question().
* **c4:** @miragon/c4-renderer no longer exports showViewsDialog, showViewSettingsDialog and showWorkspaceSettingsDialog; open them through the diagram's c4Dialogs service (showViews(), showViewSettings(view), showWorkspaceSettings()).
* **c4:** @miragon/c4-renderer no longer exports NOTATION, commandKeyLabel (from . and ./shortcuts), showAddElementDialog, confirmDeleteFromModel, modelDeletionIn or buildScene: use c4Notation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), modeler.get("c4Dialogs").showAddElement() and .deleteFromModel(selection), and the c4Scene service (SceneService: of(view), ofParse(parse, view)).

### Features

* **c4:** a ./shortcuts entry of the renderer, the e2e suite on package names ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the edit notices' texts in the renderer, the extension's state closed ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the notation's descriptor in the DSL's ./notation entry ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the renderer's vendored tokens as package exports, the web app's state in instances ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Bug Fixes

* **c4:** a broken link at a fresh start stays in the web app's address bar ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **c4:** the web app's store takes the view from the change the shell hands it ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **deps:** bump lucide-react to 1.91.0 and @dagrejs/dagre to 3.1.5 ([#752](https://github.com/Miragon/modeler-suite/issues/752)) ([bf9ce5f](https://github.com/Miragon/modeler-suite/commit/bf9ce5fb8f36bd0691a87e4fbc08ed5190e4642c))


### Code Refactoring

* **c4:** a C4Document around a parse carries the edit layer's operations ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** a C4Workspace class around the workspace's data ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** C4Workspace names an element and its kind, a ModelDeletion asks before a delete ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** remove the published API the new patterns replace ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))
* **c4:** the views and settings dialogs open as ViewDialogs and SettingsDialogs ([d0d959f](https://github.com/Miragon/modeler-suite/commit/d0d959f1a821bae29549d3b7cd885768f660afde))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-dsl bumped from 0.2.0 to 0.3.0
    * @miragon/c4-renderer bumped from 0.2.3 to 0.3.0
    * @miragon/c4-schema-model bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>context-maps-confluence: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/context-maps-confluence-v0.1.0...context-maps-confluence-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * context-maps-ide-editor bumped from 0.1.9 to 0.2.0
</details>

<details><summary>context-maps-ide-editor: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/context-maps-ide-editor-v0.1.9...context-maps-ide-editor-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.9 to 0.2.0
    * @miragon/context-maps-renderer bumped from 0.10.2 to 0.11.0
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>context-maps-vscode: 0.14.0</summary>

## [0.14.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.9...context-maps-vscode-v0.14.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.9 to 0.2.0
    * @miragon/context-maps-renderer bumped from 0.10.2 to 0.11.0
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * context-maps-ide-editor bumped from 0.1.9 to 0.2.0
</details>

<details><summary>context-maps-orca: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.8...context-maps-orca-v0.5.0) (2026-12-22)


###   BREAKING CHANGES

* **context-maps:** @miragon/context-maps-schema-model no longer exports validateDocument, canonicalize and isReservedId. Use ContextMap.of(document).validate(), serializeDocument (which writes the canonical form) and reservedIdProblem(id) !== undefined. CmDocument, BoundedContext, Relationship, Position, Size and the notation's specs are read-only types.
* **context-maps:** @miragon/context-maps-renderer no longer exports mergeContextMapText. Use contextMapsNotation.merge of @miragon/context-maps-schema-model/notation. ParseIssue of @miragon/context-maps-schema-model has a required code.
* **context-maps:** CmModeling of @miragon/context-maps-renderer no longer has updateProperties. Use the method of the intent, such as setUpstreamRoles or setColors.
* **context-maps:** @miragon/context-maps-renderer no longer exports CONTEXT_MAPS_NOTATION: use contextMapsNotation.id.

### Features

* **context-maps:** the .cm.png embedding in the schema model, the extension's diagnostics from the notation ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the notation's descriptor in the schema model's ./notation entry ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's shortcut groups in a ./shortcuts entry, the e2e suite on the apps' exports ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** the renderer's tokens as a package export, the web app's state in instances ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Bug Fixes

* **context-maps:** the .cm.png editor's diagnostics a collection of their own name ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)
* **context-maps:** the web app's link limit is the shell's longestHash ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Code Refactoring

* **context-maps:** a ContextMap class around the map's read-only data ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** only the modeling writes an element's properties, one method per intent ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))
* **context-maps:** remove the published API the new patterns replace ([c32b1d3](https://github.com/Miragon/modeler-suite/commit/c32b1d3b9b68ffa113e420dbbdcbce507a2bd191))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * context-maps-ide-editor bumped from 0.1.9 to 0.2.0
</details>

<details><summary>event-storming-confluence: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/event-storming-confluence-v0.1.0...event-storming-confluence-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/event-storming-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * event-storming-ide-editor bumped from 0.0.10 to 0.1.0
</details>

<details><summary>event-storming-ide-editor: 0.1.0</summary>

## [0.1.0](https://github.com/Miragon/modeler-suite/compare/event-storming-ide-editor-v0.0.10...event-storming-ide-editor-v0.1.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/event-storming-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
</details>

<details><summary>event-storming-vscode: 0.10.0</summary>

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/event-storming-vscode-v0.9.11...event-storming-vscode-v0.10.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/event-storming-renderer bumped from 0.11.1 to 0.12.0
    * @miragon/event-storming-schema-model bumped from 0.3.1 to 0.4.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * event-storming-ide-editor bumped from 0.0.10 to 0.1.0
</details>

<details><summary>event-storming-orca: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/event-storming-orca-v0.4.8...event-storming-orca-v0.5.0) (2026-12-22)


###   BREAKING CHANGES

* **event-storming:** @miragon/event-storming-renderer no longer exports mergeStormText. Use eventStormingNotation.merge of @miragon/event-storming-dsl/notation.
* **event-storming:** @miragon/event-storming-schema-model no longer exports sortByTimeline and assertDrawable: use Board.of(board).timeline() and Board.of(board).assertDrawable(). @miragon/event-storming-transforms is no longer released; its functions are the with& methods of Board in @miragon/event-storming-schema-model.
* **event-storming:** EventStormingModeling of @miragon/event-storming-renderer no longer has a public updateProperties. Use updateLabel, updateNote, setLinkLabel, setDrawingPoints, setStickyKind, setColor or setStrokeStyle.
* **event-storming:** @miragon/event-storming-renderer no longer exports EVENT_STORMING_NOTATION, commandKeyLabel (from . and ./board-menu), groupByAggregate or the types AggregateGroup, CommandEventPair and NamedStickies: use eventStormingNotation.id, commandKeyLabel of @miragon/modeler-shell (or ShortcutKeys.of(chrome).command(key) of @miragon/modeler-diagram-js/shortcuts), and import the aggregate grouping from @miragon/event-storming-schema-model.

### Features

* **event-storming:** the board's menu and shortcut tables in the renderer's ./board-menu entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the notation's descriptor in the DSL's ./notation entry ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** the renderer's vendored tokens as package exports ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **event-storming:** a Board class around the board's data, in place of the transforms package ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** only the modeling writes an element's properties, one method per intent ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))
* **event-storming:** remove the published API the new patterns replace ([de60b78](https://github.com/Miragon/modeler-suite/commit/de60b784d6dd739c288667520fb95d3f4d2173d6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/event-storming-dsl bumped from 0.5.0 to 0.6.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * event-storming-ide-editor bumped from 0.0.10 to 0.1.0
</details>

<details><summary>confluence-app: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/confluence-app-v0.1.0...confluence-app-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **confluence:** @miragon/modeler-confluence's ConfluenceNotation is a class built with ConfluenceNotation.of({ moduleKey, notation, refusals? }) instead of an object of names, texts and functions, and the package no longer exports ModelOutline or OutlineSection; take them from @miragon/modeler-api.

### Code Refactoring

* **confluence:** Confluence reads each notation from its NotationDescriptor ([a23fff4](https://github.com/Miragon/modeler-suite/commit/a23fff496e39f8568ca4bf9e67795c5e0a76380b))
</details>

<details><summary>value-chain-confluence: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/value-chain-confluence-v0.1.0...value-chain-confluence-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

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
</details>

<details><summary>value-chain-ide-editor: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/value-chain-ide-editor-v0.1.9...value-chain-ide-editor-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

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
</details>

<details><summary>value-chain-vscode: 0.12.0</summary>

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/value-chain-vscode-v0.11.9...value-chain-vscode-v0.12.0) (2026-12-22)


###   BREAKING CHANGES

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
    * value-chain-ide-editor bumped from 0.1.9 to 0.2.0
</details>

<details><summary>value-chain-orca: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/value-chain-orca-v0.4.8...value-chain-orca-v0.5.0) (2026-12-22)


###   BREAKING CHANGES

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
    * value-chain-ide-editor bumped from 0.1.9 to 0.2.0
</details>

<details><summary>wardley-vscode: 0.19.0</summary>

## [0.19.0](https://github.com/Miragon/modeler-suite/compare/wardley-vscode-v0.18.7...wardley-vscode-v0.19.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>wardley-maps-confluence: 0.2.0</summary>

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-confluence-v0.1.0...wardley-maps-confluence-v0.2.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>wardley-maps-ide-editor: 0.3.0</summary>

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-ide-editor-v0.2.7...wardley-maps-ide-editor-v0.3.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

<details><summary>wardley-maps-orca: 0.5.0</summary>

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/wardley-maps-orca-v0.4.9...wardley-maps-orca-v0.5.0) (2026-12-22)


###   BREAKING CHANGES

* **wardley-maps:** @miragon/wardley-transforms is no longer released; its functions are the with& methods of MapModel in @miragon/wardley-schema-model, and updateElement, findElement and compact have no replacement but MapModel.element(id).
* **wardley-maps:** @miragon/wardley-renderer no longer exports mergeOwmText. Use wardleyNotation.merge of @miragon/wardley-dsl/notation.
* **wardley-maps:** WardleyModeling of @miragon/wardley-renderer no longer has updateProperties. Use its named methods (updateLabel, setColor, setMovement, setNameLabelOffset, reshapeDrawing, setLink, setConnectionText, &).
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
</details>

---
This PR was generated with [Release Please](https://github.com/googleapis/release-please). See [documentation](https://github.com/googleapis/release-please#release-please).
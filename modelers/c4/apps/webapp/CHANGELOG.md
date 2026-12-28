# Changelog

## [0.3.1](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.3.0...c4-webapp-v0.3.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.2.2...c4-webapp-v0.3.0) (2026-12-22)


### ⚠ BREAKING CHANGES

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

## [0.2.2](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.2.1...c4-webapp-v0.2.2) (2026-12-19)


### Bug Fixes

* refuse share links that inflate past five mebibytes ([#743](https://github.com/Miragon/modeler-suite/issues/743)) ([80321bc](https://github.com/Miragon/modeler-suite/commit/80321bcc730c8da41df55da1d65288b395a1aa0d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-dsl bumped from 0.1.0 to 0.2.0
    * @miragon/c4-layout bumped from 0.1.0 to 0.1.1
    * @miragon/c4-renderer bumped from 0.2.2 to 0.2.3
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.2.0...c4-webapp-v0.2.1) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-renderer bumped from 0.2.1 to 0.2.2
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.8...c4-webapp-v0.2.0) (2026-12-08)


### Features

* **shell:** generate web app head metadata from a modeler listing ([#694](https://github.com/Miragon/modeler-suite/issues/694)) ([f94bb20](https://github.com/Miragon/modeler-suite/commit/f94bb2039e9d502e5399d10f4b63118650a82042)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)
* **shell:** prerender the start screen into the web app html ([#697](https://github.com/Miragon/modeler-suite/issues/697)) ([776ac01](https://github.com/Miragon/modeler-suite/commit/776ac013a0c672e00105a877423c7559e677ff58))


### Bug Fixes

* serve real 404s and head metadata in the web apps ([#692](https://github.com/Miragon/modeler-suite/issues/692)) ([3700472](https://github.com/Miragon/modeler-suite/commit/3700472288a92aa26a50e1676dfa715963eaeee4)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.1.8](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.7...c4-webapp-v0.1.8) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-renderer bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0

## [0.1.7](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.6...c4-webapp-v0.1.7) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.1.6](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.5...c4-webapp-v0.1.6) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.1.5](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.4...c4-webapp-v0.1.5) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.1.4](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.3...c4-webapp-v0.1.4) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.1.3](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.2...c4-webapp-v0.1.3) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-renderer bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.1...c4-webapp-v0.1.2) (2026-11-05)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/c4-webapp-v0.1.0...c4-webapp-v0.1.1) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0

## 0.1.0 (2026-11-02)


### Features

* **c4:** add the C4 modeler, compatible with Structurizr DSL ([#516](https://github.com/Miragon/modeler-suite/issues/516)) ([5044998](https://github.com/Miragon/modeler-suite/commit/50449980b0616ff1b57dfa6c6a56e2e291d85f13))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/c4-dsl bumped from 0.0.0 to 0.1.0
    * @miragon/c4-layout bumped from 0.0.0 to 0.1.0
    * @miragon/c4-renderer bumped from 0.0.0 to 0.1.0
    * @miragon/c4-schema-model bumped from 0.0.0 to 0.1.0

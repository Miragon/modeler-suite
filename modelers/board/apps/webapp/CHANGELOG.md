# Changelog

## [0.5.2](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.5.1...board-webapp-v0.5.2) (2026-12-29)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * board-suite-editors bumped from 0.4.1 to 0.5.0

## [0.5.1](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.5.0...board-webapp-v0.5.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.4.0 to 0.4.1
    * @miragon/board-renderer bumped from 0.4.0 to 0.5.0
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * board-ide-editor bumped from 0.3.0 to 0.4.0
    * board-suite-editors bumped from 0.4.0 to 0.4.1

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.4.2...board-webapp-v0.5.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **board:** @miragon/board-renderer no longer exports createBoardStore, addNode, addGroupAround, addArrow, reconnectArrow, writeDrop, writeRemoval, writeRegroup, writeGeometry, writeNoteColor, groupAround, regroup and arrowEndAt: use `new BoardStore(doc)` and its methods (`store.addNode(node, centre)`, …), and `BoardLayout.of(view).groupAround(centre, current)`, `.regroup(ids)` and `.arrowEndAt(point, reach, exclude)`.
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

## [0.4.2](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.4.1...board-webapp-v0.4.2) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.3.2 to 0.3.3
    * @miragon/board-renderer bumped from 0.2.2 to 0.3.0
    * @miragon/board-schema-model bumped from 0.2.0 to 0.3.0
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * board-ide-editor bumped from 0.2.4 to 0.2.5
    * board-suite-editors bumped from 0.3.2 to 0.3.3

## [0.4.1](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.4.0...board-webapp-v0.4.1) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.3.1 to 0.3.2
    * @miragon/board-renderer bumped from 0.2.1 to 0.2.2
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * board-ide-editor bumped from 0.2.3 to 0.2.4
    * board-suite-editors bumped from 0.3.1 to 0.3.2

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.3.1...board-webapp-v0.4.0) (2026-12-08)


### Features

* **shell:** generate web app head metadata from a modeler listing ([#694](https://github.com/Miragon/modeler-suite/issues/694)) ([f94bb20](https://github.com/Miragon/modeler-suite/commit/f94bb2039e9d502e5399d10f4b63118650a82042)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)
* **shell:** prerender the start screen into the web app html ([#697](https://github.com/Miragon/modeler-suite/issues/697)) ([776ac01](https://github.com/Miragon/modeler-suite/commit/776ac013a0c672e00105a877423c7559e677ff58))


### Bug Fixes

* serve real 404s and head metadata in the web apps ([#692](https://github.com/Miragon/modeler-suite/issues/692)) ([3700472](https://github.com/Miragon/modeler-suite/commit/3700472288a92aa26a50e1676dfa715963eaeee4)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * board-ide-editor bumped from 0.2.2 to 0.2.3

## [0.3.1](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.3.0...board-webapp-v0.3.1) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.3.0 to 0.3.1
    * @miragon/board-renderer bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * board-ide-editor bumped from 0.2.1 to 0.2.2
    * board-suite-editors bumped from 0.3.0 to 0.3.1

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.2.0...board-webapp-v0.3.0) (2026-11-17)


### Features

* **board:** show BPMN files with Miragon's BPMN modeler ([#663](https://github.com/Miragon/modeler-suite/issues/663)) ([2e9e8b5](https://github.com/Miragon/modeler-suite/commit/2e9e8b595a3ce0b912bf877cd8e3570fefedfdcc))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.2.0 to 0.3.0
    * board-ide-editor bumped from 0.2.0 to 0.2.1
    * board-suite-editors bumped from 0.2.0 to 0.3.0

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/board-webapp-v0.1.0...board-webapp-v0.2.0) (2026-11-17)


### Features

* **board:** publish @miragon/board-schema-model and @miragon/board-renderer to npm ([#662](https://github.com/Miragon/modeler-suite/issues/662)) ([6fd3ad2](https://github.com/Miragon/modeler-suite/commit/6fd3ad2aed557a708552bafb681dc24d6765736a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-host bumped from 0.1.0 to 0.2.0
    * @miragon/board-renderer bumped from 0.1.0 to 0.2.0
    * @miragon/board-schema-model bumped from 0.1.0 to 0.2.0
    * board-ide-editor bumped from 0.1.0 to 0.2.0
    * board-suite-editors bumped from 0.1.0 to 0.2.0

## 0.1.0 (2026-11-16)


### Features

* **board:** add the board modeler ([#656](https://github.com/Miragon/modeler-suite/issues/656)) ([12eda88](https://github.com/Miragon/modeler-suite/commit/12eda886b6b4d6e764e7d3588fed8a69a0a5a68d))
* **board:** give the Modeler Board an icon of its own ([#658](https://github.com/Miragon/modeler-suite/issues/658)) ([85246f6](https://github.com/Miragon/modeler-suite/commit/85246f6aabaf42b9f1eb793307539bdb65681c83))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-files bumped from 0.0.0 to 0.1.0
    * @miragon/board-host bumped from 0.0.0 to 0.1.0
    * @miragon/board-renderer bumped from 0.0.0 to 0.1.0
    * @miragon/board-schema-model bumped from 0.0.0 to 0.1.0
    * board-ide-editor bumped from 0.0.0 to 0.1.0
    * board-suite-editors bumped from 0.0.0 to 0.1.0

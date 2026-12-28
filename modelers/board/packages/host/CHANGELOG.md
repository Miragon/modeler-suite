# Changelog

## [0.4.1](https://github.com/Miragon/modeler-suite/compare/board-host-v0.4.0...board-host-v0.4.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-renderer bumped from 0.4.0 to 0.5.0

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/board-host-v0.3.3...board-host-v0.4.0) (2026-12-22)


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
    * @miragon/board-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0

## [0.3.3](https://github.com/Miragon/modeler-suite/compare/board-host-v0.3.2...board-host-v0.3.3) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-renderer bumped from 0.2.2 to 0.3.0

## [0.3.2](https://github.com/Miragon/modeler-suite/compare/board-host-v0.3.1...board-host-v0.3.2) (2026-12-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-renderer bumped from 0.2.1 to 0.2.2

## [0.3.1](https://github.com/Miragon/modeler-suite/compare/board-host-v0.3.0...board-host-v0.3.1) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-renderer bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-api bumped from 1.7.0 to 2.0.0

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/board-host-v0.2.0...board-host-v0.3.0) (2026-11-17)


### Features

* **board:** show BPMN files with Miragon's BPMN modeler ([#663](https://github.com/Miragon/modeler-suite/issues/663)) ([2e9e8b5](https://github.com/Miragon/modeler-suite/commit/2e9e8b595a3ce0b912bf877cd8e3570fefedfdcc))

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/board-host-v0.1.0...board-host-v0.2.0) (2026-11-17)


### Features

* **board:** publish @miragon/board-schema-model and @miragon/board-renderer to npm ([#662](https://github.com/Miragon/modeler-suite/issues/662)) ([6fd3ad2](https://github.com/Miragon/modeler-suite/commit/6fd3ad2aed557a708552bafb681dc24d6765736a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-renderer bumped from 0.1.0 to 0.2.0

## 0.1.0 (2026-11-16)


### Features

* **board:** add the board modeler ([#656](https://github.com/Miragon/modeler-suite/issues/656)) ([12eda88](https://github.com/Miragon/modeler-suite/commit/12eda886b6b4d6e764e7d3588fed8a69a0a5a68d))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/board-files bumped from 0.0.0 to 0.1.0
    * @miragon/board-renderer bumped from 0.0.0 to 0.1.0

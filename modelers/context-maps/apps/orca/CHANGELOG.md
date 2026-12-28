# Changelog

## [0.5.1](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.5.0...context-maps-orca-v0.5.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * context-maps-ide-editor bumped from 0.2.0 to 0.2.1

## [0.5.0](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.8...context-maps-orca-v0.5.0) (2026-12-22)


### ⚠ BREAKING CHANGES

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

## [0.4.8](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.7...context-maps-orca-v0.4.8) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.10.1 to 0.10.2
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * context-maps-ide-editor bumped from 0.1.8 to 0.1.9

## [0.4.7](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.6...context-maps-orca-v0.4.7) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * context-maps-ide-editor bumped from 0.1.7 to 0.1.8

## [0.4.6](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.5...context-maps-orca-v0.4.6) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * context-maps-ide-editor bumped from 0.1.6 to 0.1.7

## [0.4.5](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.4...context-maps-orca-v0.4.5) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.10.0 to 0.10.1
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * context-maps-ide-editor bumped from 0.1.5 to 0.1.6

## [0.4.4](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.3...context-maps-orca-v0.4.4) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * context-maps-ide-editor bumped from 0.1.4 to 0.1.5

## [0.4.3](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.2...context-maps-orca-v0.4.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * context-maps-ide-editor bumped from 0.1.3 to 0.1.4

## [0.4.2](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.1...context-maps-orca-v0.4.2) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * context-maps-ide-editor bumped from 0.1.2 to 0.1.3

## [0.4.1](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.4.0...context-maps-orca-v0.4.1) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * context-maps-ide-editor bumped from 0.1.1 to 0.1.2

## [0.4.0](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.3.0...context-maps-orca-v0.4.0) (2026-11-09)


### ⚠ BREAKING CHANGES

* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580))

### Features

* open each modeler's example from Orca's Try it button and + menu ([#608](https://github.com/Miragon/modeler-suite/issues/608)) ([26aa275](https://github.com/Miragon/modeler-suite/commit/26aa2758376744a1c3d8544ea640bbd823f3f508))
* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580)) ([c4bc3be](https://github.com/Miragon/modeler-suite/commit/c4bc3be7b506381b08047fd0460e1336cf1a5fec)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.9.1 to 0.10.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * context-maps-ide-editor bumped from 0.1.0 to 0.1.1

## [0.3.0](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.2.0...context-maps-orca-v0.3.0) (2026-11-07)


### Features

* show two features of each modeler on its Orca page ([#589](https://github.com/Miragon/modeler-suite/issues/589)) ([3a6f05b](https://github.com/Miragon/modeler-suite/commit/3a6f05bec6c99253e1fd2814a8d3984a7fe989be)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.1.3...context-maps-orca-v0.2.0) (2026-11-07)


### Features

* **context-maps:** show a cover and screenshots in Orca's plugin directory ([#585](https://github.com/Miragon/modeler-suite/issues/585)) ([77ab60e](https://github.com/Miragon/modeler-suite/commit/77ab60eaba4c458e63dc3091e16f5dbf150b0843)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)


### Bug Fixes

* bundle Geist in the Orca plugins again now that Orca's directory accepts web fonts ([#587](https://github.com/Miragon/modeler-suite/issues/587)) ([85c4fd5](https://github.com/Miragon/modeler-suite/commit/85c4fd5d165a9a63b574de9d584f7e8593c83977))

## [0.1.3](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.1.2...context-maps-orca-v0.1.3) (2026-11-07)


### Bug Fixes

* bundle only zod's English messages in the Orca plugins ([#571](https://github.com/Miragon/modeler-suite/issues/571)) ([dbe0258](https://github.com/Miragon/modeler-suite/commit/dbe0258ee6e80897af3b637ca87b22ca4849217a))

## [0.1.2](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.1.1...context-maps-orca-v0.1.2) (2026-11-07)


### Bug Fixes

* ship the Orca plugins without sourcemaps ([#565](https://github.com/Miragon/modeler-suite/issues/565)) ([32241a3](https://github.com/Miragon/modeler-suite/commit/32241a33cc36a13ec7720719cb5eaec7b425d0fb)), closes [#563](https://github.com/Miragon/modeler-suite/issues/563)

## [0.1.1](https://github.com/Miragon/modeler-suite/compare/context-maps-orca-v0.1.0...context-maps-orca-v0.1.1) (2026-11-05)


### Bug Fixes

* ship the Orca plugins without web fonts so Orca's plugin directory lists them ([#559](https://github.com/Miragon/modeler-suite/issues/559)) ([b4047c1](https://github.com/Miragon/modeler-suite/commit/b4047c15c207848eea5ac5bd699413e0ba2e07f7)), closes [#557](https://github.com/Miragon/modeler-suite/issues/557)

## 0.1.0 (2026-11-05)


### Features

* **context-maps:** open context maps in Orca ([#547](https://github.com/Miragon/modeler-suite/issues/547)) ([7a63989](https://github.com/Miragon/modeler-suite/commit/7a639897f0109b959c3b5ca7938c067863ce3479)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * context-maps-ide-editor bumped from 0.0.0 to 0.1.0

# Changelog

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/context-maps-cml-v0.1.9...context-maps-cml-v0.2.0) (2026-12-22)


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

## [0.1.9](https://github.com/Miragon/modeler-suite/compare/context-maps-cml-v0.1.8...context-maps-cml-v0.1.9) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.5.1 to 0.6.0

## [0.1.8](https://github.com/Miragon/modeler-suite/compare/context-maps-cml-v0.1.7...context-maps-cml-v0.1.8) (2026-10-30)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.5.0 to 0.5.1

## [0.1.7](https://github.com/Miragon/modeler-suite/compare/context-maps-cml-v0.1.6...context-maps-cml-v0.1.7) (2026-10-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.4.1 to 0.5.0

## [0.1.6](https://github.com/Miragon/modeler-suite/compare/context-maps-cml-v0.1.5...context-maps-cml-v0.1.6) (2026-10-25)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.4.0 to 0.4.1

## [0.1.5](https://github.com/Miragon/context-maps-modeler/compare/cml-v0.1.4...cml-v0.1.5) (2026-10-21)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.3.0 to 0.4.0

## [0.1.4](https://github.com/Miragon/context-maps-modeler/compare/cml-v0.1.3...cml-v0.1.4) (2026-10-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.2.1 to 0.3.0

## [0.1.3](https://github.com/Miragon/context-maps-modeler/compare/cml-v0.1.2...cml-v0.1.3) (2026-09-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.2.0 to 0.2.1

## [0.1.2](https://github.com/Miragon/context-maps-modeler/compare/cml-v0.1.1...cml-v0.1.2) (2026-09-02)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.1.0 to 0.2.0

## [0.1.1](https://github.com/Miragon/context-maps-modeler/compare/cml-v0.1.0...cml-v0.1.1) (2026-08-10)


### Bug Fixes

* dependabot findings ([#33](https://github.com/Miragon/context-maps-modeler/issues/33)) ([dd90470](https://github.com/Miragon/context-maps-modeler/commit/dd9047082c303fabab03ee09bfaecc54f6320be4))

## [0.1.0](https://github.com/Miragon/context-maps-modeler/compare/cml-v0.0.1...cml-v0.1.0) (2026-08-10)


### Features

* model pretty context maps ([c4ba93e](https://github.com/Miragon/context-maps-modeler/commit/c4ba93e2e4a411917aec491644314a9f7455231a))


### Bug Fixes

* modelling issues ([#4](https://github.com/Miragon/context-maps-modeler/issues/4)) ([af2c585](https://github.com/Miragon/context-maps-modeler/commit/af2c585633264418ba4463302fd5e8dd18c41904))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-schema-model bumped from 0.0.1 to 0.1.0

## Changelog

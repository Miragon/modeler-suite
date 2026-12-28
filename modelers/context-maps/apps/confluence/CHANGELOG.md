# Changelog

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/context-maps-confluence-v0.2.0...context-maps-confluence-v0.2.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-confluence bumped from 0.2.0 to 0.2.1
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * context-maps-ide-editor bumped from 0.2.0 to 0.2.1

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/context-maps-confluence-v0.1.0...context-maps-confluence-v0.2.0) (2026-12-22)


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
    * @miragon/modeler-confluence bumped from 0.1.0 to 0.2.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * context-maps-ide-editor bumped from 0.1.9 to 0.2.0

## 0.1.0 (2026-12-19)


### Features

* **context-maps:** bring Context Maps to Confluence ([#732](https://github.com/Miragon/modeler-suite/issues/732)) ([18dfeb6](https://github.com/Miragon/modeler-suite/commit/18dfeb6484d19edf193b1e8c72a5d01655a9cb71)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.10.1 to 0.10.2
    * @miragon/context-maps-schema-model bumped from 0.5.1 to 0.6.0
    * @miragon/modeler-confluence bumped from 0.0.0 to 0.1.0
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * context-maps-ide-editor bumped from 0.1.8 to 0.1.9

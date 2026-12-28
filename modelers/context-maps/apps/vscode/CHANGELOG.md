# Changelog

## [0.15.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.14.1...context-maps-vscode-v0.15.0) (2026-12-28)


### Features

* **shell:** share designIQ co-writers' pointers in the diagram-js editors ([#763](https://github.com/Miragon/modeler-suite/issues/763)) ([0ddb337](https://github.com/Miragon/modeler-suite/commit/0ddb3374c255215f9152bb369886f765bc3504a7))
* **shell:** show designIQ co-writers' selections in the VS Code editors ([#762](https://github.com/Miragon/modeler-suite/issues/762)) ([69f4fff](https://github.com/Miragon/modeler-suite/commit/69f4fff58f5dc5d6190e9d10e3a3f17682a36164))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0
    * context-maps-ide-editor bumped from 0.2.0 to 0.2.1

## [0.14.1](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.14.0...context-maps-vscode-v0.14.1) (2026-12-22)


### Bug Fixes

* send the extensions' marketplace questions to GitHub issues ([#786](https://github.com/Miragon/modeler-suite/issues/786)) ([ba1777f](https://github.com/Miragon/modeler-suite/commit/ba1777fddc39f177b21fe7a9e003b560f6fe930c))

## [0.14.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.9...context-maps-vscode-v0.14.0) (2026-12-22)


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
    * @miragon/context-maps-cml bumped from 0.1.9 to 0.2.0
    * @miragon/context-maps-renderer bumped from 0.10.2 to 0.11.0
    * @miragon/context-maps-schema-model bumped from 0.6.0 to 0.7.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0
    * context-maps-ide-editor bumped from 0.1.9 to 0.2.0

## [0.13.9](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.8...context-maps-vscode-v0.13.9) (2026-12-19)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.8 to 0.1.9
    * @miragon/context-maps-renderer bumped from 0.10.1 to 0.10.2
    * @miragon/context-maps-schema-model bumped from 0.5.1 to 0.6.0
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0
    * context-maps-ide-editor bumped from 0.1.8 to 0.1.9

## [0.13.8](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.7...context-maps-vscode-v0.13.8) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0
    * context-maps-ide-editor bumped from 0.1.7 to 0.1.8

## [0.13.7](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.6...context-maps-vscode-v0.13.7) (2026-12-08)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0
    * context-maps-ide-editor bumped from 0.1.6 to 0.1.7

## [0.13.6](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.5...context-maps-vscode-v0.13.6) (2026-11-20)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.10.0 to 0.10.1
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0
    * context-maps-ide-editor bumped from 0.1.5 to 0.1.6

## [0.13.5](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.4...context-maps-vscode-v0.13.5) (2026-11-14)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2
    * context-maps-ide-editor bumped from 0.1.4 to 0.1.5

## [0.13.4](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.3...context-maps-vscode-v0.13.4) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1
    * context-maps-ide-editor bumped from 0.1.3 to 0.1.4

## [0.13.3](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.2...context-maps-vscode-v0.13.3) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0
    * context-maps-ide-editor bumped from 0.1.2 to 0.1.3

## [0.13.2](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.1...context-maps-vscode-v0.13.2) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0
    * context-maps-ide-editor bumped from 0.1.1 to 0.1.2

## [0.13.1](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.13.0...context-maps-vscode-v0.13.1) (2026-11-09)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.9.1 to 0.10.0
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0
    * context-maps-ide-editor bumped from 0.1.0 to 0.1.1

## [0.13.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.12.2...context-maps-vscode-v0.13.0) (2026-11-05)


### Features

* **context-maps:** open context maps in Orca ([#547](https://github.com/Miragon/modeler-suite/issues/547)) ([7a63989](https://github.com/Miragon/modeler-suite/commit/7a639897f0109b959c3b5ca7938c067863ce3479)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0
    * context-maps-ide-editor bumped from 0.0.0 to 0.1.0

## [0.12.2](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.12.1...context-maps-vscode-v0.12.2) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0

## [0.12.1](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.12.0...context-maps-vscode-v0.12.1) (2026-10-31)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.9.0 to 0.9.1

## [0.12.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.11.0...context-maps-vscode-v0.12.0) (2026-10-30)


### Features

* export images and create new diagrams from an example through the shared dialogs, and ask before replacing an existing file ([#503](https://github.com/Miragon/modeler-suite/issues/503)) ([f4f719c](https://github.com/Miragon/modeler-suite/commit/f4f719c581f21c79b0d1c8cdbb35bf98fa398f89))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.8.0 to 0.9.0
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.10.1...context-maps-vscode-v0.11.0) (2026-10-30)


### Features

* **context-maps:** deprecate createShortcutsDialog of context-maps-renderer, removed in context-maps-renderer 0.9.0 ([7237c9d](https://github.com/Miragon/modeler-suite/commit/7237c9d6ba47860ac76c3087c81fb633518b7075))
* **context-maps:** implement the contract's interaction and appearance surfaces ([#277](https://github.com/Miragon/modeler-suite/issues/277)) ([00babd9](https://github.com/Miragon/modeler-suite/commit/00babd98158f6980226b7fb1de84ae30083788dd))
* **context-maps:** sync the diagram with its file through the modeler shell ([#330](https://github.com/Miragon/modeler-suite/issues/330)) ([261d301](https://github.com/Miragon/modeler-suite/commit/261d30179cfd91ba9c0dbf1819bc35b788695f5a))
* **context-maps:** use the shell's shortcuts dialog and PNG export ([#268](https://github.com/Miragon/modeler-suite/issues/268)) ([7237c9d](https://github.com/Miragon/modeler-suite/commit/7237c9d6ba47860ac76c3087c81fb633518b7075))


### Bug Fixes

* **context-maps:** end a running drag when the canvas is cleared ([00babd9](https://github.com/Miragon/modeler-suite/commit/00babd98158f6980226b7fb1de84ae30083788dd))
* **context-maps:** let an import from the change listener of a drop wait until the drop has ended ([00babd9](https://github.com/Miragon/modeler-suite/commit/00babd98158f6980226b7fb1de84ae30083788dd))
* open the source beside the diagram from the walkthrough, also after a reload ([#308](https://github.com/Miragon/modeler-suite/issues/308)) ([cc4db96](https://github.com/Miragon/modeler-suite/commit/cc4db96f54b2cd4df93e56fa6b28233cd8940d25))
* say what to do when an exported file can't be written, in every extension ([#295](https://github.com/Miragon/modeler-suite/issues/295)) ([a76a4fd](https://github.com/Miragon/modeler-suite/commit/a76a4fd536b8294ff238850da57f14113cceaa9f))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.7 to 0.1.8
    * @miragon/context-maps-renderer bumped from 0.7.1 to 0.8.0
    * @miragon/context-maps-schema-model bumped from 0.5.0 to 0.5.1
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0

## [0.10.1](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.10.0...context-maps-vscode-v0.10.1) (2026-10-28)


### Bug Fixes

* **context-maps:** show the nesting issue in the Problems view instead of overflowing the stack ([#222](https://github.com/Miragon/modeler-suite/issues/222)) ([65a2bdb](https://github.com/Miragon/modeler-suite/commit/65a2bdb3cd7301698aab7c4c7b38f6d9d5ece3d5))
* open the source to the side from the walkthrough in every extension ([#244](https://github.com/Miragon/modeler-suite/issues/244)) ([6325498](https://github.com/Miragon/modeler-suite/commit/632549862937500d1a73075711430959c09b5e39))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.7.0 to 0.7.1
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.9.1...context-maps-vscode-v0.10.0) (2026-10-28)


### Features

* add New … from Example to the New File menu of every extension ([#196](https://github.com/Miragon/modeler-suite/issues/196)) ([e1d5541](https://github.com/Miragon/modeler-suite/commit/e1d55415fbab56ce8e669406efab7a6ef677563d))


### Bug Fixes

* **context-maps:** replace the map chunk of a .cm.png instead of adding a second one ([#192](https://github.com/Miragon/modeler-suite/issues/192)) ([efca56c](https://github.com/Miragon/modeler-suite/commit/efca56cdd2f3076e773beef3ce337f1175de68b1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.6 to 0.1.7
    * @miragon/context-maps-renderer bumped from 0.6.1 to 0.7.0
    * @miragon/context-maps-schema-model bumped from 0.4.1 to 0.5.0

## [0.9.1](https://github.com/Miragon/modeler-suite/compare/context-maps-vscode-v0.9.0...context-maps-vscode-v0.9.1) (2026-10-25)


### Bug Fixes

* **context-maps:** draw the canvas in the design guide's tokens, with a Lucide team glyph ([#142](https://github.com/Miragon/modeler-suite/issues/142)) ([3ed7813](https://github.com/Miragon/modeler-suite/commit/3ed781315b92d44cd6385fa16d50beede2e30515))
* **context-maps:** keep the description prompt under the palette ([3ed7813](https://github.com/Miragon/modeler-suite/commit/3ed781315b92d44cd6385fa16d50beede2e30515))
* **context-maps:** no em dashes in tooltips, validation messages, the sample title and the walkthrough ([3ed7813](https://github.com/Miragon/modeler-suite/commit/3ed781315b92d44cd6385fa16d50beede2e30515))
* **context-maps:** ship the licence of the Material star and hand with the extension and the web app ([3ed7813](https://github.com/Miragon/modeler-suite/commit/3ed781315b92d44cd6385fa16d50beede2e30515))
* **context-maps:** write a context's name black or white, whichever reads better on its fill ([3ed7813](https://github.com/Miragon/modeler-suite/commit/3ed781315b92d44cd6385fa16d50beede2e30515))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.5 to 0.1.6
    * @miragon/context-maps-renderer bumped from 0.6.0 to 0.6.1
    * @miragon/context-maps-schema-model bumped from 0.4.0 to 0.4.1
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0

## [0.9.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.8.1...vscode-v0.9.0) (2026-10-23)


### Features

* **renderer:** start the legend card closed on every canvas size ([#95](https://github.com/Miragon/context-maps-modeler/issues/95)) ([52b1ce3](https://github.com/Miragon/context-maps-modeler/commit/52b1ce3fb2f51ff97e819fbb3b15352a70b1e809))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.5.0 to 0.6.0

## [0.8.1](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.8.0...vscode-v0.8.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1, whose VS Code driver retries a missed theme switch ([#93](https://github.com/Miragon/context-maps-modeler/issues/93)) ([e4a20cb](https://github.com/Miragon/context-maps-modeler/commit/e4a20cb6d44bd9fcb4bfc3754570b8bc093aadea))

## [0.8.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.7.2...vscode-v0.8.0) (2026-10-23)


### Features

* **renderer:** report the content bounds a host fits to (contract 1.3); apps adopt modeler-shell 0.4.0 ([#91](https://github.com/Miragon/context-maps-modeler/issues/91)) ([f515215](https://github.com/Miragon/context-maps-modeler/commit/f515215618f7544e6945d72ca1e43f9795b799f1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.4.1 to 0.5.0

## [0.7.2](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.7.1...vscode-v0.7.2) (2026-10-22)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.4.0 to 0.4.1

## [0.7.1](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.7.0...vscode-v0.7.1) (2026-10-21)


### Bug Fixes

* **vscode:** bundle jsonc-parser's ESM build so the extension activates again ([#73](https://github.com/Miragon/context-maps-modeler/issues/73)) ([55d8dad](https://github.com/Miragon/context-maps-modeler/commit/55d8dad0ab584eb1aadb41507c8e764ce3830d9f))

## [0.7.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.6.0...vscode-v0.7.0) (2026-10-21)


### Features

* implement contract 1.2 of @miragon/modeler-api with modeler-shell 0.2.2 and refuse ids the canvas cannot draw ([#70](https://github.com/Miragon/context-maps-modeler/issues/70)) ([8136ccb](https://github.com/Miragon/context-maps-modeler/commit/8136ccbe280e3068c4074ad4fb0ab65fc7aca701))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.4 to 0.1.5
    * @miragon/context-maps-renderer bumped from 0.3.0 to 0.4.0
    * @miragon/context-maps-schema-model bumped from 0.3.0 to 0.4.0

## [0.6.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.5.0...vscode-v0.6.0) (2026-10-19)


### Features

* run Context Maps on @miragon/modeler-api and @miragon/modeler-shell in VS Code and the web app ([#64](https://github.com/Miragon/context-maps-modeler/issues/64)) ([be9a0e3](https://github.com/Miragon/context-maps-modeler/commit/be9a0e3616600712fa68aebefaaf6695df2159b3))


### Bug Fixes

* **vscode:** keep the webview chrome light in dark VS Code themes ([#61](https://github.com/Miragon/context-maps-modeler/issues/61)) ([63dd5f1](https://github.com/Miragon/context-maps-modeler/commit/63dd5f16ec536ca6d201b72cb3aa990d056b13b6))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.3 to 0.1.4
    * @miragon/context-maps-renderer bumped from 0.2.1 to 0.3.0
    * @miragon/context-maps-schema-model bumped from 0.2.1 to 0.3.0

## [0.5.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.4.0...vscode-v0.5.0) (2026-10-10)


### Features

* **vscode:** file icon for *.cm.json ([#57](https://github.com/Miragon/context-maps-modeler/issues/57)) ([e6c9f58](https://github.com/Miragon/context-maps-modeler/commit/e6c9f58bab9c6f53ac651ab0315a199c1ae9f83c))
* **vscode:** one language with JSON highlighting for *.cm and *.cm.json ([#59](https://github.com/Miragon/context-maps-modeler/issues/59)) ([dd50bdc](https://github.com/Miragon/context-maps-modeler/commit/dd50bdc8e37f8be8c187868ac94c744a6f09ff3d))

## [0.4.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.3.1...vscode-v0.4.0) (2026-10-08)


### Features

* use the Miragon modeler icon for app, favicon and file icons ([#55](https://github.com/Miragon/context-maps-modeler/issues/55)) ([3e4bb14](https://github.com/Miragon/context-maps-modeler/commit/3e4bb1443ce9ccfc12a139746ca8e80b368fefa5))

## [0.3.1](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.3.0...vscode-v0.3.1) (2026-09-22)


### Bug Fixes

* **deps:** align shared runtime deps with peerDependencies convention ([#49](https://github.com/Miragon/context-maps-modeler/issues/49)) ([b3aba28](https://github.com/Miragon/context-maps-modeler/commit/b3aba28a72d37992645cd85d5b7fd67f63f78a4f))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.2 to 0.1.3
    * @miragon/context-maps-renderer bumped from 0.2.0 to 0.2.1
    * @miragon/context-maps-schema-model bumped from 0.2.0 to 0.2.1

## [0.3.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.2.0...vscode-v0.3.0) (2026-09-02)


### Features

* **renderer:** ship context pad, notation legend and palette tools ([#41](https://github.com/Miragon/context-maps-modeler/issues/41)) ([cdcd1d6](https://github.com/Miragon/context-maps-modeler/commit/cdcd1d650df73db106fedb5e072d526ca511f17a))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-cml bumped from 0.1.1 to 0.1.2
    * @miragon/context-maps-renderer bumped from 0.1.0 to 0.2.0
    * @miragon/context-maps-schema-model bumped from 0.1.0 to 0.2.0

## [0.2.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.1.0...vscode-v0.2.0) (2026-08-12)


### Features

* add vs-code plugin panel and legend ([#34](https://github.com/Miragon/context-maps-modeler/issues/34)) ([acadb76](https://github.com/Miragon/context-maps-modeler/commit/acadb7678a5ba9d2c50ecee5fd4b6899e93ceb24))

## [0.1.0](https://github.com/Miragon/context-maps-modeler/compare/vscode-v0.0.1...vscode-v0.1.0) (2026-08-10)


### Features

* adopt Miragon corporate identity ([#23](https://github.com/Miragon/context-maps-modeler/issues/23)) ([2f22053](https://github.com/Miragon/context-maps-modeler/commit/2f220530f37e79e81a729f8956d9fa72a9d91e69))
* model pretty context maps ([c4ba93e](https://github.com/Miragon/context-maps-modeler/commit/c4ba93e2e4a411917aec491644314a9f7455231a))
* show a starting page when no diagram is present ([#24](https://github.com/Miragon/context-maps-modeler/issues/24)) ([d69e677](https://github.com/Miragon/context-maps-modeler/commit/d69e677992e29322273fe18f83e31f1a2ed7d5c2))


### Bug Fixes

* modelling issues ([#4](https://github.com/Miragon/context-maps-modeler/issues/4)) ([af2c585](https://github.com/Miragon/context-maps-modeler/commit/af2c585633264418ba4463302fd5e8dd18c41904))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/context-maps-renderer bumped from 0.0.1 to 0.1.0
    * @miragon/context-maps-schema-model bumped from 0.0.1 to 0.1.0

## Changelog

# Changelog

## [0.2.1](https://github.com/Miragon/modeler-suite/compare/modeler-confluence-v0.2.0...modeler-confluence-v0.2.1) (2026-12-28)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/modeler-confluence-v0.1.0...modeler-confluence-v0.2.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **confluence:** @miragon/modeler-confluence's ConfluenceNotation is a class built with ConfluenceNotation.of({ moduleKey, notation, refusals? }) instead of an object of names, texts and functions, and the package no longer exports ModelOutline or OutlineSection; take them from @miragon/modeler-api.

### Code Refactoring

* **confluence:** Confluence reads each notation from its NotationDescriptor ([a23fff4](https://github.com/Miragon/modeler-suite/commit/a23fff496e39f8568ca4bf9e67795c5e0a76380b))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-api bumped from 2.0.0 to 2.1.0
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0

## 0.1.0 (2026-12-19)


### Features

* add @miragon/modeler-confluence, the notation-free core of the Confluence app ([#727](https://github.com/Miragon/modeler-suite/issues/727)) ([aa3ff11](https://github.com/Miragon/modeler-suite/commit/aa3ff11247cc45f9fc9c8eafa18e38bb1c4be444)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **business-model-canvas:** bring the Business Model Canvas to Confluence ([#734](https://github.com/Miragon/modeler-suite/issues/734)) ([c2b771c](https://github.com/Miragon/modeler-suite/commit/c2b771cc4896af23ab3c7b097072e89454a946e2)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **context-maps:** bring Context Maps to Confluence ([#732](https://github.com/Miragon/modeler-suite/issues/732)) ([18dfeb6](https://github.com/Miragon/modeler-suite/commit/18dfeb6484d19edf193b1e8c72a5d01655a9cb71)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **event-storming:** bring Event Storming to Confluence, with the Forge app Miragon Modelers ([#729](https://github.com/Miragon/modeler-suite/issues/729)) ([18dae97](https://github.com/Miragon/modeler-suite/commit/18dae97e5234928629ac45882c51e43aee9ee94a)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **team-topologies:** bring Team Topologies to Confluence ([#731](https://github.com/Miragon/modeler-suite/issues/731)) ([28e8da1](https://github.com/Miragon/modeler-suite/commit/28e8da18d14e9a18d551a661287c3b33d440b76e)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **value-chain:** bring Value Chain to Confluence ([#733](https://github.com/Miragon/modeler-suite/issues/733)) ([bfa564d](https://github.com/Miragon/modeler-suite/commit/bfa564d6d0ddd77aa0b798e7d10477ad1b45e646)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **wardley-maps:** bring Wardley Maps to Confluence ([#730](https://github.com/Miragon/modeler-suite/issues/730)) ([5b95f9a](https://github.com/Miragon/modeler-suite/commit/5b95f9ac73715393267e766a4ba39a806897344e)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Bug Fixes

* load the model picker's pictures as they come into view ([#746](https://github.com/Miragon/modeler-suite/issues/746)) ([bd55a27](https://github.com/Miragon/modeler-suite/commit/bd55a279f67a9771ecaf60fb5aceca8010a1a1cf)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* refuse other apps' custom content in the model tools and the page export ([#745](https://github.com/Miragon/modeler-suite/issues/745)) ([034b2eb](https://github.com/Miragon/modeler-suite/commit/034b2ebc196c2cf61217984f98b1f10e6add984e)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)
* **wardley-maps:** open a relative link in Confluence as the space's map of that name ([#747](https://github.com/Miragon/modeler-suite/issues/747)) ([2673f29](https://github.com/Miragon/modeler-suite/commit/2673f2933cdbdf6d9e32d1880ac28986bb2ba8a7)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0

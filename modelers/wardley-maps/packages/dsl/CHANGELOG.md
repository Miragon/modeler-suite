# Changelog

## [0.11.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.10.0...wardley-dsl-v0.11.0) (2026-12-19)


### Features

* newModelText for every modeler ([#758](https://github.com/Miragon/modeler-suite/issues/758)) ([a4adc98](https://github.com/Miragon/modeler-suite/commit/a4adc98bb2387022ad45f632b72e5f6ce3b2c12f))
* **wardley-maps:** codes on parse diagnostics and the source map exported ([#756](https://github.com/Miragon/modeler-suite/issues/756)) ([ce515db](https://github.com/Miragon/modeler-suite/commit/ce515db582cb371a0e12f164ea933baeb0d893e9))

## [0.10.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.9.0...wardley-dsl-v0.10.0) (2026-11-05)


### Features

* **wardley-maps:** open Wardley maps in Orca ([#548](https://github.com/Miragon/modeler-suite/issues/548)) ([646ef3d](https://github.com/Miragon/modeler-suite/commit/646ef3d4c22f00f7b9337fc2ba5d5de77052f8ad)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)

## [0.9.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.8.1...wardley-dsl-v0.9.0) (2026-11-03)


### Features

* **wardley-maps:** mark linked elements and warn about broken map links ([#535](https://github.com/Miragon/modeler-suite/issues/535)) ([ad760b7](https://github.com/Miragon/modeler-suite/commit/ad760b78587d8771c0625a94b833f1799f92083e))
* **wardley-maps:** update map links when a map is renamed or moved ([ad760b7](https://github.com/Miragon/modeler-suite/commit/ad760b78587d8771c0625a94b833f1799f92083e))

## [0.8.1](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.8.0...wardley-dsl-v0.8.1) (2026-10-30)


### Bug Fixes

* **wardley-maps:** draw multi-line names clear of pipeline edges and save a typed backslash-n as text ([#307](https://github.com/Miragon/modeler-suite/issues/307)) ([15bd9cb](https://github.com/Miragon/modeler-suite/commit/15bd9cb66d887691d53db6357cb31555d9f1354c))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-schema-model bumped from 0.6.0 to 0.6.1

## [0.8.0](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.7.1...wardley-dsl-v0.8.0) (2026-10-28)


### Features

* **wardley-maps:** break a label's line with Shift+Enter ([#253](https://github.com/Miragon/modeler-suite/issues/253)) ([8314e7c](https://github.com/Miragon/modeler-suite/commit/8314e7ce6283151ead8d697f7c1f0e0b84354339))

## [0.7.1](https://github.com/Miragon/modeler-suite/compare/wardley-dsl-v0.7.0...wardley-dsl-v0.7.1) (2026-10-25)


### Bug Fixes

* **wardley-maps:** write diagnostics, toasts and tooltips without em dashes ([#149](https://github.com/Miragon/modeler-suite/issues/149)) ([9ca9a2c](https://github.com/Miragon/modeler-suite/commit/9ca9a2c9671fa4039e3bae89d7e76289af7b8f17))

## [0.7.0](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.6.0...dsl-v0.7.0) (2026-10-20)


### Features

* implement the modeler-api contract and mount the modeler shell in VS Code and the web app ([#134](https://github.com/Miragon/wardley-maps-modeler/issues/134)) ([4510c7a](https://github.com/Miragon/wardley-maps-modeler/commit/4510c7a629be826fa27ad563ff49700e4121a1f9))

## [0.6.0](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.3...dsl-v0.6.0) (2026-10-17)


### Features

* UX overhaul of the modeler and undoable, DSL-safe map resizing ([#131](https://github.com/Miragon/wardley-maps-modeler/issues/131)) ([4416f8f](https://github.com/Miragon/wardley-maps-modeler/commit/4416f8f8840b90f1b17ce5692b8496364b4e3dcb))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-schema-model bumped from 0.5.1 to 0.6.0

## [0.5.3](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.2...dsl-v0.5.3) (2026-10-08)


### Bug Fixes

* **dsl:** never throw, keep round-trips stable and report what the parser drops ([#121](https://github.com/Miragon/wardley-maps-modeler/issues/121)) ([dbf52c2](https://github.com/Miragon/wardley-maps-modeler/commit/dbf52c281eb38a2747032ed175833f1e9a827acb))

## [0.5.2](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.1...dsl-v0.5.2) (2026-09-22)


### Bug Fixes

* **deps:** declare consumer-shared runtime libs as ranged peer dependencies ([#113](https://github.com/Miragon/wardley-maps-modeler/issues/113)) ([322523c](https://github.com/Miragon/wardley-maps-modeler/commit/322523ccf57cd3e8f4d4d235ee216400f3379ff1))


### Dependencies

* The following workspace dependencies were updated
  * dependencies
    * @miragon/wardley-schema-model bumped from 0.5.0 to 0.5.1

## [0.5.1](https://github.com/Miragon/wardley-maps-modeler/compare/dsl-v0.5.0...dsl-v0.5.1) (2026-08-06)


### Bug Fixes

* **renderer:** single anchor for eponymous component + pipeline pairs ([#40](https://github.com/Miragon/wardley-maps-modeler/issues/40)) ([ae44a9f](https://github.com/Miragon/wardley-maps-modeler/commit/ae44a9fceb453ac668ed8449e442ab8a8491ddd1))

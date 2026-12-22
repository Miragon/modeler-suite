# Changelog

## [0.2.0](https://github.com/Miragon/modeler-suite/compare/modeler-operations-v0.1.0...modeler-operations-v0.2.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **operations:** the kit's free functions that took one subject are methods of their class now. within, overlaps, blocker, beside and sweep are methods of new Rectangle(rect); sweep takes its step, margin and limit as one SweepStride. connectRectangles is new RectanglesRoute(source, target).connect(ends, hints). parseOps(ops, grammar, operations) takes the engine's OpGrammar. In ./conformance, apply, contextOf, notationOf, targetOf and texts are methods of new KitRun(subject), and engineRun(engine, ctx) is new DirectEngineRun(engine, ctx).

### Code Refactoring

* **operations:** the kit on the suite's architecture rules, copied again from designIQ ([3acff84](https://github.com/Miragon/modeler-suite/commit/3acff846ee750f385dc11203ad8d8f4b12b713cc))

## 0.1.0 (2026-12-19)


### Features

* add @miragon/modeler-operations ([#766](https://github.com/Miragon/modeler-suite/issues/766)) ([962edff](https://github.com/Miragon/modeler-suite/commit/962edff299644188683a2f02ed506b4586d8d7ef))

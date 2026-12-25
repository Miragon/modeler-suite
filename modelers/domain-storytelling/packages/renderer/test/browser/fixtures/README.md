# Fixtures of the renderer's browser tests

| Folder                    | What                                                                                                                                                                                                                                                                                      |
| ------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `egon-core/`              | Byte copies of egon-core's reviewed canonical texts (`src/modeler/infrastructure/collaborative/__tests__/fixtures/` at tag `v0.6.1`, commit `928c228`, GPL-3.0-or-later like this folder): two stories the contract kit holds the client to, and in `merge/` the texts of its text merge. |
| `legacy/`                 | Byte copies of egon-core's import fixtures `egn_export_version_4_0_0.json`, `dst_export_version_1_5_0.json` and `dst_export_version_2_2_0.json`, renamed to `.egn` so Prettier leaves them alone: stories as egon.io wrote them, which import but are not canonical.                      |
| `../../../../../example/` | The suite's own example story (`EXAMPLE_DOCUMENT` of the schema model), the first canonical text of the kit.                                                                                                                                                                              |

`merge/groups-in-each-other.*` and `merge/two-palette-orders.*` carry a base of their own, which
the contract's merge cases (one base for every fixture) do not take; they stay for a test that
binds them as egon-core's own merge tests do.

egon-core's README of its fixtures says how each text was made and reviewed. Never regenerate a
file here from this repository's output: copy it again from egon-core, and review the bytes.

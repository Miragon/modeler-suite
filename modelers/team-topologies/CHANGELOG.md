# Changelog

## [0.29.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.28.0...team-topologies-v0.29.0) (2027-01-01)


### Features

* **team-topologies:** batches keep the lanes of a stack together ([#827](https://github.com/Miragon/modeler-suite/issues/827)) ([491722a](https://github.com/Miragon/modeler-suite/commit/491722adbf165b4d6f42e32f77f3ca828b475a03))
* **team-topologies:** read every lane a platform serves through a stack ([#822](https://github.com/Miragon/modeler-suite/issues/822)) ([aa50d94](https://github.com/Miragon/modeler-suite/commit/aa50d94503998675ef94e61002cc05b8e7885d0d))
* **team-topologies:** redraw draws lanes on the drawing guide's grid ([#824](https://github.com/Miragon/modeler-suite/issues/824)) ([6b58605](https://github.com/Miragon/modeler-suite/commit/6b58605df472b8398ad0d19afbce29bbb6ad49c1))


### Bug Fixes

* **team-topologies:** read a gap of exactly 60 as one wherever the drawing stands ([#826](https://github.com/Miragon/modeler-suite/issues/826)) ([24fbdda](https://github.com/Miragon/modeler-suite/commit/24fbddaec8758cf41cf1e0f2f43a1fb663c2e680))

## [0.28.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.27.0...team-topologies-v0.28.0) (2026-12-29)


### Features

* **team-topologies:** add @miragon/team-topologies-operations ([#818](https://github.com/Miragon/modeler-suite/issues/818)) ([5022d47](https://github.com/Miragon/modeler-suite/commit/5022d4713ee25c3c0516cda34f528e7fad3cfb8b))
* **team-topologies:** interaction ends in the schema model ([#817](https://github.com/Miragon/modeler-suite/issues/817)) ([fb496da](https://github.com/Miragon/modeler-suite/commit/fb496da79720f5285ac015847216cb29a7c90011))


### Bug Fixes

* use the standard folder layout in the modelers' skills ([#807](https://github.com/Miragon/modeler-suite/issues/807)) ([dcaab79](https://github.com/Miragon/modeler-suite/commit/dcaab79be823ad00be11142ff721258febca1f4f))

## [0.27.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.26.1...team-topologies-v0.27.0) (2026-12-28)


### Features

* **shell:** share designIQ co-writers' pointers in the diagram-js editors ([#763](https://github.com/Miragon/modeler-suite/issues/763)) ([0ddb337](https://github.com/Miragon/modeler-suite/commit/0ddb3374c255215f9152bb369886f765bc3504a7))
* **shell:** show designIQ co-writers' selections in the VS Code editors ([#762](https://github.com/Miragon/modeler-suite/issues/762)) ([69f4fff](https://github.com/Miragon/modeler-suite/commit/69f4fff58f5dc5d6190e9d10e3a3f17682a36164))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.19.0 to 0.20.0

## [0.26.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.26.0...team-topologies-v0.26.1) (2026-12-22)


### Bug Fixes

* send the extensions' marketplace questions to GitHub issues ([#786](https://github.com/Miragon/modeler-suite/issues/786)) ([ba1777f](https://github.com/Miragon/modeler-suite/commit/ba1777fddc39f177b21fe7a9e003b560f6fe930c))

## [0.26.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.25.0...team-topologies-v0.26.0) (2026-12-22)


### ⚠ BREAKING CHANGES

* **team-topologies:** the fields of TtDocument, its elements, the notation specs, DocumentIssue and ParseResult are readonly, and their arrays readonly arrays; code that changed a parsed document in place builds a new one instead.
* **team-topologies:** @miragon/team-topologies-renderer no longer exports mergeTeamTopologiesText. Use teamTopologiesNotation.merge of @miragon/team-topologies-schema-model/notation.
* **team-topologies:** TtModeling no longer has updateProperties. Use its methods per intent: updateLabel, setTeamType, setInteractionMode, setColors and setDescription.
* **team-topologies:** @miragon/team-topologies-renderer no longer exports TEAM_TOPOLOGIES_NOTATION, parseDocumentText, iconMarkup or the type IconMarkupOptions: use teamTopologiesNotation.id, Topology.parse(text).document of @miragon/team-topologies-schema-model, and iconMarkup of @miragon/modeler-shell for the exported ICON_* nodes.

### Features

* **team-topologies:** the apps and e2e suite through the packages' exports ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** the notation's descriptor in the schema model's ./notation entry ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))


### Bug Fixes

* **deps:** bump lucide-react to 1.91.0 and @dagrejs/dagre to 3.1.5 ([#752](https://github.com/Miragon/modeler-suite/issues/752)) ([bf9ce5f](https://github.com/Miragon/modeler-suite/commit/bf9ce5fb8f36bd0691a87e4fbc08ed5190e4642c))
* **team-topologies:** Confluence saves a diagram whose annotation only loses its connector ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** the title dialog's functions work taken off it again ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce)), refs [#728](https://github.com/Miragon/modeler-suite/issues/728)


### Code Refactoring

* **team-topologies:** read-only schema data and a Topology class around it ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** remove the published API the new patterns replace ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))
* **team-topologies:** the renderer on @miragon/modeler-diagram-js ([baf9a98](https://github.com/Miragon/modeler-suite/commit/baf9a98be07efa5f2a5be7a0df12f3c38e7ecfce))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.18.0 to 0.19.0

## [0.25.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.24.1...team-topologies-v0.25.0) (2026-12-19)


### Features

* newModelText for every modeler ([#758](https://github.com/Miragon/modeler-suite/issues/758)) ([a4adc98](https://github.com/Miragon/modeler-suite/commit/a4adc98bb2387022ad45f632b72e5f6ce3b2c12f))
* **team-topologies:** bring Team Topologies to Confluence ([#731](https://github.com/Miragon/modeler-suite/issues/731)) ([28e8da1](https://github.com/Miragon/modeler-suite/commit/28e8da18d14e9a18d551a661287c3b33d440b76e)), refs [#724](https://github.com/Miragon/modeler-suite/issues/724)


### Bug Fixes

* **team-topologies:** wrap labels by the measured widths of their glyphs ([#737](https://github.com/Miragon/modeler-suite/issues/737)) ([ccc595a](https://github.com/Miragon/modeler-suite/commit/ccc595a94b4453f0231f34261e9e2baa0c39570c)), refs [#517](https://github.com/Miragon/modeler-suite/issues/517)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.17.0 to 0.18.0

## [0.24.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.24.0...team-topologies-v0.24.1) (2026-12-11)


### Bug Fixes

* **deps:** bump the npm-production-minor-patch group across 2 directories with 4 updates ([#716](https://github.com/Miragon/modeler-suite/issues/716)) ([a4641b2](https://github.com/Miragon/modeler-suite/commit/a4641b202d9353a4cb66763ee9b24ffbbde23ec1))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.16.0 to 0.17.0

## [0.24.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.23.0...team-topologies-v0.24.0) (2026-12-08)


### Features

* **shell:** add a discoverability case to the conformance kit ([#696](https://github.com/Miragon/modeler-suite/issues/696)) ([0a10cc9](https://github.com/Miragon/modeler-suite/commit/0a10cc965814f6b4c90e699fdd2dfe6e32f0c16e))
* **shell:** generate web app head metadata from a modeler listing ([#694](https://github.com/Miragon/modeler-suite/issues/694)) ([f94bb20](https://github.com/Miragon/modeler-suite/commit/f94bb2039e9d502e5399d10f4b63118650a82042)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)
* **shell:** prerender the start screen into the web app html ([#697](https://github.com/Miragon/modeler-suite/issues/697)) ([776ac01](https://github.com/Miragon/modeler-suite/commit/776ac013a0c672e00105a877423c7559e677ff58))


### Bug Fixes

* serve real 404s and head metadata in the web apps ([#692](https://github.com/Miragon/modeler-suite/issues/692)) ([3700472](https://github.com/Miragon/modeler-suite/commit/3700472288a92aa26a50e1676dfa715963eaeee4)), closes [#691](https://github.com/Miragon/modeler-suite/issues/691)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.15.0 to 0.16.0

## [0.23.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.22.2...team-topologies-v0.23.0) (2026-11-20)


### ⚠ BREAKING CHANGES

* **api:** @miragon/modeler-api/conformance no longer exports apiVersionsCompatible; import it from @miragon/modeler-api. Hosts match on the major, so a host on modeler-api 1.x refuses every modeler built against 2.x until it moves its own pin to 2.x.

### Features

* **api:** add mergeItemsByOccurrence for lists without ids ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** name the merge kit's cases after their laws, M1 to M5 ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** stop re-exporting apiVersionsCompatible from /conformance ([#676](https://github.com/Miragon/modeler-suite/issues/676)) ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))


### Bug Fixes

* **api:** keep both sides' changes in a text too large for the line table ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** merge a large rewrite by its trivial cases ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))
* **api:** report a fresh viewer's non-finite view state as such, not as a throw of getViewState ([748ac54](https://github.com/Miragon/modeler-suite/commit/748ac54ffebeefc86994e720ec13bbed0de1af4c))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.14.2 to 0.15.0

## [0.22.2](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.22.1...team-topologies-v0.22.2) (2026-11-14)


### Bug Fixes

* **deps:** bump lucide-react from 1.68.0 to 1.70.0 in the npm-production-minor-patch group across 1 directory ([#643](https://github.com/Miragon/modeler-suite/issues/643)) ([7bafa22](https://github.com/Miragon/modeler-suite/commit/7bafa22d426b52a4a32bba2d8d1528398dae7ea8))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.14.1 to 0.14.2

## [0.22.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.22.0...team-topologies-v0.22.1) (2026-11-12)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.14.0 to 0.14.1

## [0.22.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.21.1...team-topologies-v0.22.0) (2026-11-12)


### ⚠ BREAKING CHANGES

* **shell:** add a palette drag case and a document hook to the conformance kit ([#645](https://github.com/Miragon/modeler-suite/issues/645))

### Features

* **shell:** add a palette drag case and a document hook to the conformance kit ([#645](https://github.com/Miragon/modeler-suite/issues/645)) ([bec53d1](https://github.com/Miragon/modeler-suite/commit/bec53d1365dde7c4185a5d570f07b779149ee934))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.13.0 to 0.14.0

## [0.21.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.21.0...team-topologies-v0.21.1) (2026-11-11)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.12.0 to 0.13.0

## [0.21.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.20.0...team-topologies-v0.21.0) (2026-11-09)


### ⚠ BREAKING CHANGES

* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580))

### Features

* open each modeler's example from Orca's Try it button and + menu ([#608](https://github.com/Miragon/modeler-suite/issues/608)) ([26aa275](https://github.com/Miragon/modeler-suite/commit/26aa2758376744a1c3d8544ea640bbd823f3f508))
* **shell:** merge an agent's write into a modeler's unsaved edits in Orca ([#580](https://github.com/Miragon/modeler-suite/issues/580)) ([c4bc3be](https://github.com/Miragon/modeler-suite/commit/c4bc3be7b506381b08047fd0460e1336cf1a5fec)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)
* **team-topologies:** merge an outside write into a draft ([#576](https://github.com/Miragon/modeler-suite/issues/576)) ([7511829](https://github.com/Miragon/modeler-suite/commit/751182918d7ddd7ec891328816b0bc178187db69)), closes [#539](https://github.com/Miragon/modeler-suite/issues/539)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.11.0 to 0.12.0

## [0.20.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.19.0...team-topologies-v0.20.0) (2026-11-07)


### Features

* show two features of each modeler on its Orca page ([#589](https://github.com/Miragon/modeler-suite/issues/589)) ([3a6f05b](https://github.com/Miragon/modeler-suite/commit/3a6f05bec6c99253e1fd2814a8d3984a7fe989be)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)

## [0.19.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.18.3...team-topologies-v0.19.0) (2026-11-07)


### Features

* **team-topologies:** show a cover and screenshots in Orca's plugin directory ([#584](https://github.com/Miragon/modeler-suite/issues/584)) ([ded1b2d](https://github.com/Miragon/modeler-suite/commit/ded1b2d4ac6c5d1ef8b61a8affcda2f1dda543b2)), closes [#572](https://github.com/Miragon/modeler-suite/issues/572)


### Bug Fixes

* bundle Geist in the Orca plugins again now that Orca's directory accepts web fonts ([#587](https://github.com/Miragon/modeler-suite/issues/587)) ([85c4fd5](https://github.com/Miragon/modeler-suite/commit/85c4fd5d165a9a63b574de9d584f7e8593c83977))

## [0.18.3](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.18.2...team-topologies-v0.18.3) (2026-11-07)


### Bug Fixes

* bundle only zod's English messages in the Orca plugins ([#571](https://github.com/Miragon/modeler-suite/issues/571)) ([dbe0258](https://github.com/Miragon/modeler-suite/commit/dbe0258ee6e80897af3b637ca87b22ca4849217a))

## [0.18.2](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.18.1...team-topologies-v0.18.2) (2026-11-07)


### Bug Fixes

* ship the Orca plugins without sourcemaps ([#565](https://github.com/Miragon/modeler-suite/issues/565)) ([32241a3](https://github.com/Miragon/modeler-suite/commit/32241a33cc36a13ec7720719cb5eaec7b425d0fb)), closes [#563](https://github.com/Miragon/modeler-suite/issues/563)

## [0.18.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.18.0...team-topologies-v0.18.1) (2026-11-05)


### Bug Fixes

* ship the Orca plugins without web fonts so Orca's plugin directory lists them ([#559](https://github.com/Miragon/modeler-suite/issues/559)) ([b4047c1](https://github.com/Miragon/modeler-suite/commit/b4047c15c207848eea5ac5bd699413e0ba2e07f7)), closes [#557](https://github.com/Miragon/modeler-suite/issues/557)

## [0.18.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.17.1...team-topologies-v0.18.0) (2026-11-05)


### Features

* **team-topologies:** open Team Topologies diagrams in Orca ([#546](https://github.com/Miragon/modeler-suite/issues/546)) ([a47d33a](https://github.com/Miragon/modeler-suite/commit/a47d33afd670ceac322e59c9f1fc775b16e93e54)), closes [#537](https://github.com/Miragon/modeler-suite/issues/537)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.10.0 to 0.11.0

## [0.17.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.17.0...team-topologies-v0.17.1) (2026-11-03)


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.9.0 to 0.10.0

## [0.17.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.16.0...team-topologies-v0.17.0) (2026-10-30)


### ⚠ BREAKING CHANGES

* **team-topologies:** the renderer no longer exports createShortcutsDialog or its types ShortcutsDialog and ShortcutsDialogChrome, deprecated since 0.16.0, and its stylesheet drops the .tt-shortcuts__* rules. Open the modeler shell's dialog with shell.showShortcutsDialog(diagramShortcuts(shell, options)), or, in a host without a mounted shell, with the standalone showShortcutsDialog(groups, { container }) of @miragon/modeler-shell.
* **team-topologies:** the renderer no longer exports geistFontFaceCss, embedSvgStyles, GEIST_UNICODE_RANGES or the type GeistFontDataUrls, deprecated since 0.16.0. Rasterise an exported SVG with svgToPng(svg, { background }) of @miragon/modeler-shell/export, which embeds the Geist subsets the text needs, or, in a host with a rasteriser of its own, embed them with embedGeist(svg, faces) from the same entry.

### Features

* export images and create new diagrams from an example through the shared dialogs, and ask before replacing an existing file ([#503](https://github.com/Miragon/modeler-suite/issues/503)) ([f4f719c](https://github.com/Miragon/modeler-suite/commit/f4f719c581f21c79b0d1c8cdbb35bf98fa398f89))
* **team-topologies:** remove the deprecated Geist font helpers of the renderer ([a7f1ee3](https://github.com/Miragon/modeler-suite/commit/a7f1ee364d2d6a2641992c9bd9d1dd8bc4b0090d))
* **team-topologies:** remove the deprecated keyboard shortcuts dialog and Geist font helpers of the renderer ([#465](https://github.com/Miragon/modeler-suite/issues/465)) ([a7f1ee3](https://github.com/Miragon/modeler-suite/commit/a7f1ee364d2d6a2641992c9bd9d1dd8bc4b0090d))


### Bug Fixes

* **team-topologies:** give the palette without the shell a keyboard path and glass, and draw the canvas focus ring and dialog buttons by the guide in high contrast ([#450](https://github.com/Miragon/modeler-suite/issues/450)) ([22a2d1d](https://github.com/Miragon/modeler-suite/commit/22a2d1d408b12671c196a7648d0bf0b2bcf8dea0))
* **team-topologies:** give the palette without the shell the guide's tooltip, call the lasso "Lasso", and mark the entries the read-only lock disables ([#475](https://github.com/Miragon/modeler-suite/issues/475)) ([1d99207](https://github.com/Miragon/modeler-suite/commit/1d99207ee03687a003ae8e4c1d0cd97c3b7396ba))
* **team-topologies:** keep the palette's tooltip within the guide's width, and let a host delay the read-only marks ([#489](https://github.com/Miragon/modeler-suite/issues/489)) ([45ee4a6](https://github.com/Miragon/modeler-suite/commit/45ee4a6161c20ad51307aeddbd1d0da3949e7c09))
* **team-topologies:** put the armed lasso down with Enter or Space, and show it as pressed only while it is armed ([22a2d1d](https://github.com/Miragon/modeler-suite/commit/22a2d1d408b12671c196a7648d0bf0b2bcf8dea0))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.8.0 to 0.9.0

## [0.16.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.15.1...team-topologies-v0.16.0) (2026-10-30)


### ⚠ BREAKING CHANGES

* **team-topologies:** saveSVG() no longer draws a white sheet (rect.tt-export-paper) behind the diagram, so an exported SVG is transparent like the other notations' exports. A host that embeds the SVG on a coloured or dark background lays its own background under it; a PNG takes the guide's §10.7 background from the shell's svgToPng.

### Features

* **team-topologies:** deprecate createShortcutsDialog and the Geist helpers of team-topologies-renderer, removed in team-topologies 0.17.0 ([07a069c](https://github.com/Miragon/modeler-suite/commit/07a069c17ef66a4add377e03955767d7e14c5c0c))
* **team-topologies:** draw the template contours below 3:1 on an underlay in high contrast ([beb60d1](https://github.com/Miragon/modeler-suite/commit/beb60d1807cb6af98c7587afe8e30387c912a532))
* **team-topologies:** implement the contract's interaction and appearance surfaces ([#278](https://github.com/Miragon/modeler-suite/issues/278)) ([beb60d1](https://github.com/Miragon/modeler-suite/commit/beb60d1807cb6af98c7587afe8e30387c912a532))
* **team-topologies:** sync the diagram with its file through the modeler shell ([#333](https://github.com/Miragon/modeler-suite/issues/333)) ([bfff410](https://github.com/Miragon/modeler-suite/commit/bfff4104c61c7637e0a839613a021baa2a9d0f2d))
* **team-topologies:** use the shell's shortcuts dialog and PNG export, and drop the export sheet ([#267](https://github.com/Miragon/modeler-suite/issues/267)) ([07a069c](https://github.com/Miragon/modeler-suite/commit/07a069c17ef66a4add377e03955767d7e14c5c0c))


### Bug Fixes

* finish an import and keep the imported document when a host destroys the modeler from a listener the import triggers ([d962f54](https://github.com/Miragon/modeler-suite/commit/d962f54216c01f28639ec3253f3d7c580e22f728))
* keep the palette's focus ring whole, and keep each modeler's palette styles to its own canvas ([#392](https://github.com/Miragon/modeler-suite/issues/392)) ([c620895](https://github.com/Miragon/modeler-suite/commit/c620895610885730b7650480ac1b5bd94f0bb8d8))
* leave a key to the page when the host hid the canvas, also before the browser moves the focus away ([#424](https://github.com/Miragon/modeler-suite/issues/424)) ([aa03583](https://github.com/Miragon/modeler-suite/commit/aa035831d1a388df4305c54aafc33b7f1641360e))
* leave a key to the page when the host hid the modeler, also in its context pads, editors and popovers ([#446](https://github.com/Miragon/modeler-suite/issues/446)) ([0c596f3](https://github.com/Miragon/modeler-suite/commit/0c596f3cd900af2cc3c07da7586e765e878235e0))
* let a host destroy the modeler from a listener that an import calls ([#443](https://github.com/Miragon/modeler-suite/issues/443)) ([ec807d3](https://github.com/Miragon/modeler-suite/commit/ec807d303d907c73fed9d50044be85719d7469d0))
* let a host destroy the modeler from any listener when the user drops, presses Escape or creates an element ([#396](https://github.com/Miragon/modeler-suite/issues/396)) ([572a753](https://github.com/Miragon/modeler-suite/commit/572a7537504999fee59a29f3251cc7f4d4a6f85e))
* let a host destroy the modeler from the selection listener that reveal() triggers ([#426](https://github.com/Miragon/modeler-suite/issues/426)) ([d962f54](https://github.com/Miragon/modeler-suite/commit/d962f54216c01f28639ec3253f3d7c580e22f728))
* let a host destroy the modeler from the selection listener when the user starts a drag ([#370](https://github.com/Miragon/modeler-suite/issues/370)) ([b2f03e7](https://github.com/Miragon/modeler-suite/commit/b2f03e7faeb01377cb246553c97067eeaaad49a9))
* let a host destroy the modeler while the pointer rests on a palette entry ([#414](https://github.com/Miragon/modeler-suite/issues/414)) ([94b9c89](https://github.com/Miragon/modeler-suite/commit/94b9c895d12fea430d96a89c7f7472f36df1812b))
* open the source beside the diagram from the walkthrough, also after a reload ([#308](https://github.com/Miragon/modeler-suite/issues/308)) ([cc4db96](https://github.com/Miragon/modeler-suite/commit/cc4db96f54b2cd4df93e56fa6b28233cd8940d25))
* say what to do when an exported file can't be written, in every extension ([#295](https://github.com/Miragon/modeler-suite/issues/295)) ([a76a4fd](https://github.com/Miragon/modeler-suite/commit/a76a4fd536b8294ff238850da57f14113cceaa9f))
* **team-topologies:** draw no white sheet behind an exported diagram, so an SVG is transparent and a PNG fills the guide's background ([07a069c](https://github.com/Miragon/modeler-suite/commit/07a069c17ef66a4add377e03955767d7e14c5c0c))
* **team-topologies:** draw the palette's focus ring by the guide in high contrast, in a narrow canvas and in forced colours ([#431](https://github.com/Miragon/modeler-suite/issues/431)) ([855e50a](https://github.com/Miragon/modeler-suite/commit/855e50aed9a3ba7dfa8121b6d728877d4eab56dd))
* **team-topologies:** drop the shadow of the palette's tooltip in high contrast ([855e50a](https://github.com/Miragon/modeler-suite/commit/855e50aed9a3ba7dfa8121b6d728877d4eab56dd))
* **team-topologies:** end a drag cleanly when an import comes from the selection listener at its start ([#343](https://github.com/Miragon/modeler-suite/issues/343)) ([10cdc58](https://github.com/Miragon/modeler-suite/commit/10cdc58ec99038cac2ddebe75282c03b46fceae7))
* **team-topologies:** keep the shadows and the 2px focus rings where a host asks for normal contrast on a high-contrast page ([855e50a](https://github.com/Miragon/modeler-suite/commit/855e50aed9a3ba7dfa8121b6d728877d4eab56dd))
* **team-topologies:** let an import made during a drop wait until the drop has ended ([beb60d1](https://github.com/Miragon/modeler-suite/commit/beb60d1807cb6af98c7587afe8e30387c912a532))
* **team-topologies:** let an import wait until the user's action has finished ([#316](https://github.com/Miragon/modeler-suite/issues/316)) ([4fa091a](https://github.com/Miragon/modeler-suite/commit/4fa091a0d106d601eb0dfda455a906234ff73236))
* write a shared value at each of its places in JSON, and stop with an error before its copies exhaust the memory ([#363](https://github.com/Miragon/modeler-suite/issues/363)) ([4c324b9](https://github.com/Miragon/modeler-suite/commit/4c324b96386f9739a8243d45a3a47879a26ad10f))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.7.0 to 0.8.0

## [0.15.1](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.15.0...team-topologies-v0.15.1) (2026-10-28)


### Bug Fixes

* open the source to the side from the walkthrough in every extension ([#244](https://github.com/Miragon/modeler-suite/issues/244)) ([6325498](https://github.com/Miragon/modeler-suite/commit/632549862937500d1a73075711430959c09b5e39))
* re-vendor cd-canvas.css of design guide 1.27.0 in the five renderers ([#255](https://github.com/Miragon/modeler-suite/issues/255)) ([9f412c0](https://github.com/Miragon/modeler-suite/commit/9f412c0018ba8ecc82838e4dac71bf09e2a20795))
* **team-topologies:** bound the nesting check's memory and issues ([#224](https://github.com/Miragon/modeler-suite/issues/224)) ([2881f98](https://github.com/Miragon/modeler-suite/commit/2881f986284c1b15bafd2509ba49374af3c25989))
* **team-topologies:** cancel a running drag or palette create when a text is imported ([#205](https://github.com/Miragon/modeler-suite/issues/205)) ([ba6dc21](https://github.com/Miragon/modeler-suite/commit/ba6dc21f8abeec4c8eda1aceb340bd923a545e73))
* **team-topologies:** keep the Problems view from overflowing the stack on deep text after a comment, a broken string or a closing bracket of the other kind ([2881f98](https://github.com/Miragon/modeler-suite/commit/2881f986284c1b15bafd2509ba49374af3c25989))
* **team-topologies:** name a nesting issue by the first four keys of its path in the Problems view ([2881f98](https://github.com/Miragon/modeler-suite/commit/2881f986284c1b15bafd2509ba49374af3c25989))
* **team-topologies:** replace the diagram chunk of a .tt.png instead of adding a second one ([#209](https://github.com/Miragon/modeler-suite/issues/209)) ([45a32b2](https://github.com/Miragon/modeler-suite/commit/45a32b26872de8ddeba04225417ad87332273d7d))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.6.0 to 0.7.0

## [0.15.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.14.0...team-topologies-v0.15.0) (2026-10-28)


### ⚠ BREAKING CHANGES

* **team-topologies:** TtViewerOptions, CollaborativeTeamTopologiesOptions and TtPaletteConfig no longer take freeRectCenter, deprecated since 0.12; pass freeArea: { center } instead, which already won when a host passed both.
* **team-topologies:** the renderer no longer exports ICON_MENU, ICON_PLUS, ICON_MINUS, ICON_MAXIMIZE, ICON_DOWNLOAD and ICON_X; take the icons of a host's chrome from @miragon/modeler-shell (its ICONS and iconMarkup have menu, plus, minus, maximize and x) and Lucide's download from lucide-static. The canvas icons and iconMarkup stay.
* **team-topologies:** Viewer, NavigatedViewer and Modeler no longer have fitToView(); importDocument fits the diagram unless it gets fit: false, a host on the modeler shell fits through the shell's viewport, and any other host fits on demand with get("canvas").zoom("fit-viewport"), which keeps the undo history that a second import resets but leaves no strip free under the palette.
* **team-topologies:** Viewer, NavigatedViewer and Modeler no longer have setMeta(); a Modeler renames the diagram with get("ttModeling").setTitle(title), one undo step, and a Viewer or NavigatedViewer, which has no ttModeling, takes a new title with importDocument({ ...exportDocument(), title }, { fit: false }); getMeta() still reads the title.
* **team-topologies:** parseDocument refuses a document whose objects and arrays nest more than 100 levels deep (MAX_NESTING_DEPTH, the document counting as the first level), with an issue at the first level too deep; keep the data of unknown fields shallower than that.

### Features

* add New … from Example to the New File menu of every extension ([#196](https://github.com/Miragon/modeler-suite/issues/196)) ([e1d5541](https://github.com/Miragon/modeler-suite/commit/e1d55415fbab56ce8e669406efab7a6ef677563d))
* **team-topologies:** remove fitToView from the viewers ([8207974](https://github.com/Miragon/modeler-suite/commit/82079743e93801d17567881bc2926c14133fa64e))
* **team-topologies:** remove setMeta from the viewers ([8207974](https://github.com/Miragon/modeler-suite/commit/82079743e93801d17567881bc2926c14133fa64e))
* **team-topologies:** remove the deprecated palette field, host-chrome icons, fitToView and setMeta, and limit document depth ([#194](https://github.com/Miragon/modeler-suite/issues/194)) ([8207974](https://github.com/Miragon/modeler-suite/commit/82079743e93801d17567881bc2926c14133fa64e))
* **team-topologies:** stop exporting the host-chrome icons from the renderer ([8207974](https://github.com/Miragon/modeler-suite/commit/82079743e93801d17567881bc2926c14133fa64e))


### Bug Fixes

* **team-topologies:** refuse documents nested more than 100 levels deep ([8207974](https://github.com/Miragon/modeler-suite/commit/82079743e93801d17567881bc2926c14133fa64e))
* **team-topologies:** report files too deep for the JSON tree parser in the Problems view ([8207974](https://github.com/Miragon/modeler-suite/commit/82079743e93801d17567881bc2926c14133fa64e))

## [0.14.0](https://github.com/Miragon/modeler-suite/compare/team-topologies-v0.13.2...team-topologies-v0.14.0) (2026-10-25)


### Features

* **shell:** check the production webview bundle under its CSP in the kit ([#156](https://github.com/Miragon/modeler-suite/issues/156)) ([a205a0b](https://github.com/Miragon/modeler-suite/commit/a205a0b9208fbed703b8e210320f847c8b9db607))
* **shell:** run the kit per document and check that an empty file opens at 100 % with its hint ([#157](https://github.com/Miragon/modeler-suite/issues/157)) ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **shell:** treat EditContext and Monaco editors as text fields ([#137](https://github.com/Miragon/modeler-suite/issues/137)) ([ebacfca](https://github.com/Miragon/modeler-suite/commit/ebacfcacbadb6359d6acb2401486a6e9a8da5669))
* **team-topologies:** export menu content, legend rows and dialogs from the renderer ([#128](https://github.com/Miragon/modeler-suite/issues/128)) ([116cdfe](https://github.com/Miragon/modeler-suite/commit/116cdfeba484b029bfc263c8cc4e63239cb6ceeb))


### Bug Fixes

* **context-maps:** show the empty-file hint on an empty map after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **event-storming:** show the empty-file hint on an empty board after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **plugin:** show the empty-file hint after "New diagram" in the new-modeler template's web app ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **shell:** name a shifted chip's keys for US and German in aria-keyshortcuts ([#154](https://github.com/Miragon/modeler-suite/issues/154)) ([fc2009e](https://github.com/Miragon/modeler-suite/commit/fc2009edad59315cddfa3b5c95c5b3dd05213dd1))
* **team-topologies:** draw the interaction fills opaque and the palette tooltip in the guide's look ([#150](https://github.com/Miragon/modeler-suite/issues/150)) ([2308a20](https://github.com/Miragon/modeler-suite/commit/2308a20a2258e29412c064082d68c70435cc45f1))
* **team-topologies:** drop the em dashes from the tt-format checker's report ([#152](https://github.com/Miragon/modeler-suite/issues/152)) ([6e56192](https://github.com/Miragon/modeler-suite/commit/6e56192f0669988cbc86f1ea17589f8997d08432))
* **team-topologies:** frame label text past its shape in SVG and PNG exports ([#123](https://github.com/Miragon/modeler-suite/issues/123)) ([9cecff4](https://github.com/Miragon/modeler-suite/commit/9cecff41499ad3c77d910a203b000d2c6154768e))
* **team-topologies:** show palette tooltips at their entry and keep the context pad in the free area ([#130](https://github.com/Miragon/modeler-suite/issues/130)) ([6718bc2](https://github.com/Miragon/modeler-suite/commit/6718bc24bb978e9b75a34c7fd1f32eed60aa6510))
* **team-topologies:** show the empty-file hint on an empty diagram after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))
* **team-topologies:** take canvas keys only from the focused canvas ([#141](https://github.com/Miragon/modeler-suite/issues/141)) ([24127e5](https://github.com/Miragon/modeler-suite/commit/24127e57fa6521f493ceb572698aaa98d69cbdf0))
* **value-chain:** show the empty-file hint on an empty diagram after the web app's start screen ([1fe2a53](https://github.com/Miragon/modeler-suite/commit/1fe2a53470f9401b7a29878a509511b8b77cdfe3))


### Dependencies

* The following workspace dependencies were updated
  * devDependencies
    * @miragon/modeler-shell bumped from 0.5.0 to 0.6.0

## [0.13.2](https://github.com/Miragon/team-topologies-modeler/compare/v0.13.1...v0.13.2) (2026-10-24)


### Bug Fixes

* **deps:** adopt modeler-shell 0.5.0, whose legend starts closed ([#156](https://github.com/Miragon/team-topologies-modeler/issues/156)) ([737ae5a](https://github.com/Miragon/team-topologies-modeler/commit/737ae5a0524732de976514d6fec2ae012cd84d12))

## [0.13.1](https://github.com/Miragon/team-topologies-modeler/compare/v0.13.0...v0.13.1) (2026-10-23)


### Bug Fixes

* **deps:** adopt modeler-shell 0.4.1 for a VS Code smoke that retries a missed theme switch ([#154](https://github.com/Miragon/team-topologies-modeler/issues/154)) ([71d1b31](https://github.com/Miragon/team-topologies-modeler/commit/71d1b31f24ebf6fe3f3ba03d4dc9747f23de9150))

## [0.13.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.12.0...v0.13.0) (2026-10-23)


### Features

* **renderer:** report the content bounds a host fits to and adopt modeler-shell 0.4.0 ([#151](https://github.com/Miragon/team-topologies-modeler/issues/151)) ([3603dfb](https://github.com/Miragon/team-topologies-modeler/commit/3603dfb467da0a2e6ee9ae65598bd5d52e5a0d83))

## [0.12.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.11.2...v0.12.0) (2026-10-21)


### ⚠ BREAKING CHANGES

* parseDocument and documentIdProblems refuse ids that name a built-in property of JavaScript objects (constructor, toString, __proto__, hasOwnProperty, valueOf, ...).
* **schema-model:** parseDocument refuses a version 2 or 3 document with an interaction that has no position or size instead of dropping that interaction.

### Features

* explain the notation in the legend, tighten document checks and implement modeler-api 1.2 ([#129](https://github.com/Miragon/team-topologies-modeler/issues/129)) ([bb58b61](https://github.com/Miragon/team-topologies-modeler/commit/bb58b612429efb451bdbe51695282b0365c587ab))

## [0.11.2](https://github.com/Miragon/team-topologies-modeler/compare/v0.11.1...v0.11.2) (2026-10-20)


### Bug Fixes

* **renderer:** ship the design tokens in a cascade layer so a host's own tokens win ([#126](https://github.com/Miragon/team-topologies-modeler/issues/126)) ([05dd296](https://github.com/Miragon/team-topologies-modeler/commit/05dd296b167f098f651580706ef87c55a797049a))

## [0.11.1](https://github.com/Miragon/team-topologies-modeler/compare/v0.11.0...v0.11.1) (2026-10-20)


### Bug Fixes

* **vscode:** bundle jsonc-parser's ESM build so the extension activates again ([#123](https://github.com/Miragon/team-topologies-modeler/issues/123)) ([748a2ec](https://github.com/Miragon/team-topologies-modeler/commit/748a2ecea4ed3e57ec6bea761bfcf903ac0640ab))

## [0.11.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.10.1...v0.11.0) (2026-10-20)


### ⚠ BREAKING CHANGES

* parseDocument keeps unknown fields instead of stripping them and rejects duplicate and reserved ids; serializeDocument(doc) ends with "\n".
* **renderer:** the canvas no longer binds +, -, Shift+0 and Shift+1; importDocument fires no commandStack.changed, rejects colliding ids and takes { fit }; palette entries are no tab stops and react to a click with detail 0 instead of keydown; the canvas svg has no role="group".

### Features

* adopt @miragon/modeler-api and @miragon/modeler-shell in VS Code and the web app ([#122](https://github.com/Miragon/team-topologies-modeler/issues/122)) ([72cbf24](https://github.com/Miragon/team-topologies-modeler/commit/72cbf247ea64c71d09add4ae113213e12857ba2a))
* Miragon design system UI/UX overhaul, VS Code inspector and stacked-lane layout ([#118](https://github.com/Miragon/team-topologies-modeler/issues/118)) ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))
* **plugin:** ship the Team Topologies skills as a Claude Code plugin ([#109](https://github.com/Miragon/team-topologies-modeler/issues/109)) ([98bc278](https://github.com/Miragon/team-topologies-modeler/commit/98bc2781b6a77c52baa1a27beedfdbf21f3916bc))
* **plugin:** teach stacked stream-aligned lanes in the Team Topologies skills ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))
* **renderer:** apply the Miragon design system and make the canvas keyboard-accessible ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))
* **schema-model:** lay out the example with stacked stream-aligned lanes ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))
* **ui:** add a private package with the inspector and legend shared by both apps ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))
* **vscode:** add the inspector and a legend toggle to the custom editor ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))
* **webapp:** redesign the editor chrome and guard against losing a diagram ([60e1ec6](https://github.com/Miragon/team-topologies-modeler/commit/60e1ec67982bad6c23dec29d8a3cb8fd17a46fa3))


### Bug Fixes

* **ci:** sign Claude's dependency-repair commits ([#116](https://github.com/Miragon/team-topologies-modeler/issues/116)) ([1f389ea](https://github.com/Miragon/team-topologies-modeler/commit/1f389ea9787b831039f858bc840f567605258e31))
* **ci:** skip npm ci before the Claude dependency repair ([#115](https://github.com/Miragon/team-topologies-modeler/issues/115)) ([00dbadf](https://github.com/Miragon/team-topologies-modeler/commit/00dbadf05a64fe7075f9cb2236c666ec4fea0ebe))
* **renderer:** only emit Lucide elements and attributes from iconMarkup ([#119](https://github.com/Miragon/team-topologies-modeler/issues/119)) ([ef29878](https://github.com/Miragon/team-topologies-modeler/commit/ef298784566f7735f901c4c28a84a1da18d0070b))


### Reverts

* **ci:** drop commit signing for Claude's dependency repair ([#117](https://github.com/Miragon/team-topologies-modeler/issues/117)) ([313a213](https://github.com/Miragon/team-topologies-modeler/commit/313a213d9cc99097e9922f8518e4f6023d9020e3))

## [0.10.1](https://github.com/Miragon/team-topologies-modeler/compare/v0.10.0...v0.10.1) (2026-10-10)


### Bug Fixes

* **vscode:** one JSON language for *.tt and *.ttm.json ([#107](https://github.com/Miragon/team-topologies-modeler/issues/107)) ([14331f1](https://github.com/Miragon/team-topologies-modeler/commit/14331f122e01a9af81bb5b03e5deabc7e86cea00))

## [0.10.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.9.0...v0.10.0) (2026-10-10)


### Features

* **vscode:** file icon for *.ttm.json ([#105](https://github.com/Miragon/team-topologies-modeler/issues/105)) ([e63b177](https://github.com/Miragon/team-topologies-modeler/commit/e63b1770f756d8b8e38db9ea3b56fd5cc6be83dc))

## [0.9.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.8.0...v0.9.0) (2026-10-08)


### Features

* use the Team Topologies modeler icon for app, favicon and .tt files ([#101](https://github.com/Miragon/team-topologies-modeler/issues/101)) ([6aa6016](https://github.com/Miragon/team-topologies-modeler/commit/6aa60163982e0db0e877c2f504e3e3df8a16261e))

## [0.8.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.7.1...v0.8.0) (2026-09-28)


### ⚠ BREAKING CHANGES

* DOCUMENT_VERSION is 3 and TtDocument has a required `annotations` array (v1/v2 documents migrate on parse; an empty list is not serialised, so re-saving a v2 file only changes its version). isTtElement() now matches shapes only; annotation connectors are TtAssociation.

### Features

* multi-selection, text annotations and in-place label editing ([#94](https://github.com/Miragon/team-topologies-modeler/issues/94)) ([533e49a](https://github.com/Miragon/team-topologies-modeler/commit/533e49a113dcea50315b98def48afaf28364b880))

## [0.7.1](https://github.com/Miragon/team-topologies-modeler/compare/v0.7.0...v0.7.1) (2026-09-22)


### Bug Fixes

* **deps:** publish shared runtime libs as ranged peerDependencies ([#88](https://github.com/Miragon/team-topologies-modeler/issues/88)) ([90f1aa5](https://github.com/Miragon/team-topologies-modeler/commit/90f1aa56a74310bf5d63261929e3c9541d75b7eb))

## [0.7.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.6.0...v0.7.0) (2026-09-18)


### Features

* **webapp:** left-align legal footer and add dynamic copyright ([#57](https://github.com/Miragon/team-topologies-modeler/issues/57)) ([069620c](https://github.com/Miragon/team-topologies-modeler/commit/069620c3c7589d641ee82f35dea7ba27e8edf238))

## [0.6.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.5.0...v0.6.0) (2026-07-17)


### Features

* adopt Miragon corporate identity ([#52](https://github.com/Miragon/team-topologies-modeler/issues/52)) ([900be13](https://github.com/Miragon/team-topologies-modeler/commit/900be13fdba1377789d66f27f7cd260fb3888b49))
* **renderer:** add copy & paste of elements ([#56](https://github.com/Miragon/team-topologies-modeler/issues/56)) ([b9b13a3](https://github.com/Miragon/team-topologies-modeler/commit/b9b13a3b754c6314f258c086952d18f0004c57bc))

## [0.5.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.4.0...v0.5.0) (2026-07-09)


### Features

* **webapp:** add empty-state welcome card and start empty ([#47](https://github.com/Miragon/team-topologies-modeler/issues/47)) ([3376b87](https://github.com/Miragon/team-topologies-modeler/commit/3376b87120bc34a3e668d5ee9c8885f720580e66))

## [0.4.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.3.1...v0.4.0) (2026-07-07)


### Features

* **dev:** adopt documented Portless setup for worktree-aware dev URLs ([#31](https://github.com/Miragon/team-topologies-modeler/issues/31)) ([2155439](https://github.com/Miragon/team-topologies-modeler/commit/2155439858dea3af7023cf2cf0156a1b071fdabc))
* **vscode:** add Get Started walkthrough and align README with Miragon Modeler reference ([#41](https://github.com/Miragon/team-topologies-modeler/issues/41)) ([a4afbad](https://github.com/Miragon/team-topologies-modeler/commit/a4afbad61606a87fa77fedac6448c9a2130e9794))

## [0.3.1](https://github.com/Miragon/team-topologies-modeler/compare/v0.3.0...v0.3.1) (2026-06-22)


### Bug Fixes

* README badges + repository URL casing for npm provenance (0.3.1) ([#27](https://github.com/Miragon/team-topologies-modeler/issues/27)) ([9a09a36](https://github.com/Miragon/team-topologies-modeler/commit/9a09a36b5308156a8d5dfd9b1a39870e48785790))

## [0.3.0](https://github.com/Miragon/team-topologies-modeler/compare/v0.2.0...v0.3.0) (2026-06-22)


### Features

* setup vs-code plugin ([#2](https://github.com/Miragon/team-topologies-modeler/issues/2)) ([91f8103](https://github.com/Miragon/team-topologies-modeler/commit/91f81036b9079ddab129db0c92a548ca167e8a94))
* **webapp:** legal notice footer + Portless named dev URL ([#16](https://github.com/Miragon/team-topologies-modeler/issues/16)) ([77f7ab4](https://github.com/Miragon/team-topologies-modeler/commit/77f7ab431d59c64fcc4105e8d6eb96113b4c8402))


### Bug Fixes

* **deps:** clear all npm audit advisories + Miragon favicon ([#21](https://github.com/Miragon/team-topologies-modeler/issues/21)) ([bf1d090](https://github.com/Miragon/team-topologies-modeler/commit/bf1d090074201de690aa924a6f75b72b09f8306c))
* **deps:** clear all npm audit advisories + Miragon favicon ([#21](https://github.com/Miragon/team-topologies-modeler/issues/21)) ([7095661](https://github.com/Miragon/team-topologies-modeler/commit/70956619aa2e157d76bdbf591b97db56b6000ee5))
* stop elements gluing together and unify the platform team border ([#13](https://github.com/Miragon/team-topologies-modeler/issues/13)) ([10ff90f](https://github.com/Miragon/team-topologies-modeler/commit/10ff90f6e71034e1368691668d7d42a91abb0eb8))

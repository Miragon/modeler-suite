---
name: new-modeler
disable-model-invocation: true
description: Build a new Miragon modeler end to end, or bring an existing diagram-js modeler onto the Miragon modeler platform - one notation per repository with a DOM-free schema-model and text DSL, a diagram-js renderer that implements the @miragon/modeler-api contract (conformance kit in the browser tests), a web app, a VS Code custom editor and an Orca plugin on @miragon/modeler-shell (shell conformance kit in e2e), the Miragon design system, exact pins with ranged peers, release-please with npm trusted publishing and the VS Code Marketplace and Open VSX. Use when the user wants to start a modeler for a new notation, scaffold a modeler repository from the template, check a modeler repository against the platform conventions, upgrade one to a new contract or shell release, or prepare a renderer for Design IQ.
---

# Build a Miragon modeler

A Miragon modeler is one notation in one repository: a plain-text file is the source of truth, a
diagram-js renderer shows and edits it, and three apps put the renderer in front of users, a web
app, a VS Code custom editor and an [Orca](https://orca.dev) custom editor. Three shared
packages keep the family uniform: [`@miragon/modeler-api`][api] (the collaborative-modeler contract every host binds, its
conformance kits and the notation descriptor), [`@miragon/modeler-shell`][shell] (the chrome around the canvas, its
conformance kit and the page objects of its e2e suites) and [`@miragon/modeler-diagram-js`][kit] (what every renderer on diagram-js shares: the edit lock, the property command, the key scope and the contract adapter's plumbing). The modelers follow the suite's [architecture rules][rules], and so does the template. Seven modelers follow this recipe, all in
[Miragon/modeler-suite](https://github.com/Miragon/modeler-suite) next to the two packages, C4
without an Orca editor; read the one closest to your notation:

| Modeler                                 | Closest when your notation …                                                           |
| --------------------------------------- | -------------------------------------------------------------------------------------- |
| [`modelers/event-storming`][es]         | has a line DSL and stickies; the pilot, nearest to the template                        |
| [`modelers/value-chain`][vc]            | is small and stored as JSON; uses diagram-js-direct-editing                            |
| [`modelers/team-topologies`][tt]        | has a legend, an inspector and a JSON format; one release component                    |
| [`modelers/context-maps`][cm]           | imports and exports a foreign format (Context Mapper CML) next to its own              |
| [`modelers/wardley-maps`][wardley]      | has a fixed plot (axes, stages), notes and a large DSL; the most complete              |
| [`modelers/business-model-canvas`][bmc] | is a fixed grid of blocks with stickies, stored as YAML                                |
| [`modelers/c4`][c4]                     | keeps a foreign text format (Structurizr DSL) losslessly; lays views out automatically |

## Start from the template

[`assets/template/`](assets/template/) is a minimal, runnable modeler for a toy notation (labelled
nodes in a line DSL). Once `brand-assets.mjs` has copied the design-system files in (step 1 of
[After copying](#after-copying)), it builds, passes both conformance kits on the `web` and `ide`
hosts and packages a VSIX and an Orca plugin. Copy it with the script, which fills every
placeholder and refuses a non-empty target:

```sh
node ${CLAUDE_PLUGIN_ROOT}/skills/new-modeler/scripts/new-modeler.mjs ../capability-map-modeler \
  --notation capability-map --name "Capability Map" --ext capmap --repo capability-map-modeler
```

(Outside the plugin, run [`scripts/new-modeler.mjs`](scripts/new-modeler.mjs) from this skill's
directory.)

| Placeholder        | Option       | Example                  | Becomes                                                                                     |
| ------------------ | ------------ | ------------------------ | ------------------------------------------------------------------------------------------- |
| `__NOTATION__`     | `--notation` | `capability-map`         | package names `@miragon/<notation>-*`, `meta.notation`, CSS prefix, VS Code ids, file names |
| `__DISPLAY_NAME__` | `--name`     | `Capability Map`         | titles, the app name `<Name> Modeler`, the VS Code display name                             |
| `__EXT__`          | `--ext`      | `capmap`                 | the file extension, without the dot                                                         |
| `__REPO__`         | `--repo`     | `capability-map-modeler` | `github.com/Miragon/<repo>`, the VS Code extension name, the VSIX file                      |

The template's `@miragon/modeler-api`, `@miragon/modeler-shell` and `@miragon/modeler-diagram-js` pins are the current releases
(release-please rewrites them in this repository on every release; a kit still on `0.0.0` installs only from this repository's packs, as `.github/scripts/template-instance.mjs` does, until its first release); its third-party pins are the
ones Wardley Maps and Event Storming run on (plus `ovsx`, pinned so the Open VSX publish runs a
known version), and the new repository's Dependabot moves them on.

### After copying

1. **Design-system files** (see [design system](references/design-system.md#vendor-the-files)): from
   the repository root, `node <miragon-brand plugin>/scripts/brand-assets.mjs --init`, then
   `brand-assets.mjs --add skills/modeler-tool-design/assets/<file> packages/renderer/src/theme/<file>`
   for `cd-tokens.generated.css`, `cd-tokens.generated.json` and `cd-canvas.css`. This writes
   `.miragon/brand-assets.yaml` and `.miragon/brand-assets.sha256`, which CI checks; never edit the
   copies. Then `miragon-komet-blau.svg` from the `miragon-brand:corporate-design` skill
   (`assets/logo/`) into `apps/webapp/public/`.
2. **Icons**: the notation's modeler icon from the `miragon-brand:icon-design` skill
   (`assets/modeler-icons/`; a new notation gets one there first) as
   `apps/webapp/public/favicon.svg`, as `apps/vscode/icon.png` with `"icon": "icon.png"` in
   `apps/vscode/package.json` (the Marketplace needs it), and as `apps/orca/assets/icon.png` with
   `"icon": "assets/icon.png"` in `apps/orca/orca-plugin.json` (Orca's plugin directory shows it;
   its `cover` and `screenshots` go in `apps/orca/images/`).
3. `git init`, then `npm install` (writes the lockfile CI's `npm ci` needs),
   `npx playwright install chromium` and `npm run format` (the placeholders changed line lengths).
4. Run every check once: `npm run lint`, `npm run format:check`, `npm run depcruise`,
   `npm run build`, `npm test`, `npm run test:browser`, `npm run test:e2e`, `npm run build:webapp`,
   `npm run build:vscode`, `npm run build:orca` and `npm run test:vscode:docker`, once as it is
   and once with `VSCODE_VERSION=1.96.0` (the `engines.vscode` floor). It runs the built extension
   in a real VS Code inside a Linux container, so no window opens and takes the focus; it needs
   Docker, and its first run builds the image and downloads VS Code. `npm run test:orca:docker`
   does the same for the Orca plugin. `brand-assets.mjs --check` reports no
   finding. All green before the first commit, which is signed (`git commit -S -m "feat: …"`).
5. **GitHub**: the environments `npm` and `vscode-marketplace`, the release-please app (`RELEASE_PLEASE_APP_CLIENT_ID`,
   `RELEASE_PLEASE_APP_PRIVATE_KEY`; Dependabot's auto-merge uses it too, with the label `auto-merge`),
   required signed commits, and `ci-ok` (the CI gate) and `validate-pr-title` as the only required
   checks on `main`, once `ci-ok` has run there (see
   [repository](references/repository.md#the-merge-gate)). The first
   release of every npm package is published by hand once, see
   [releases](references/releases.md#first-release-of-a-package).
6. Replace the toy notation, test by test: the grammar in `packages/dsl`, the model in
   `packages/schema-model`, shapes and tools in `packages/renderer`, the notation's descriptor in
   `packages/dsl/src/notation/` (its findings and their codes, the outline, the merge and its fixtures in
   `packages/dsl/test/notation/index.test.ts`, the example, which `example/` repeats), the fixtures of the
   conformance test, and the extension's walkthrough
   (`apps/vscode/media/walkthrough/`, its step texts in `apps/vscode/package.json`), which
   describes the example and the notation.

## Build it in this order

1. **Model, text format and descriptor, DOM-free.** A lossless round trip: the serializer is a fixpoint of its
   parser, unknown lines and fields survive, element ids are written into the text; the model's data is read-only. The DSL's `./notation` entry exports the notation's `NotationDescriptor`, whose unit tests run the contract's notation and merge kits. See
   [repository](references/repository.md#the-dom-boundary) and
   [contract](references/contract.md#the-notation-descriptor).
2. **Renderer and contract.** The renderer builds on `@miragon/modeler-diagram-js` and exports `createCollaborativeModeler` and
   `createCollaborativeViewer`; the conformance kit runs in `npm run test:browser` with every hook
   filled, so a skip or an advisory fails. Its folders stand in layers, each reached through its `index.ts`. See [contract](references/contract.md) and [repository](references/repository.md#folders-and-layers).
3. **Apps on the shell.** The web app on the `web` host (the shell's `startWebModeler`), the VS Code webview and the Orca editor
   on the `ide` host (one editor in `apps/ide-editor` for both), all through the contract factory;
   the shell's kit runs in `e2e` against all three on the shell's page objects, and smoke tests open the built extension in a
   real VS Code and the built plugin in a real Orca. See [shell](references/shell.md).
4. **Design system.** Vendored tokens in a cascade layer, roles only, light until the joint
   dark-mode release, brand-lint on. See [design system](references/design-system.md).
5. **Releases.** One release-please component per package, npm trusted publishing, VSIX to the
   Marketplace and Open VSX. See [releases](references/releases.md).
6. **Design IQ.** What a renderer must hold for Design IQ to embed it. See
   [Design IQ](references/design-iq.md).

## Done when

- The format package's `./notation` entry exports the notation's descriptor, and its unit tests run `registerNotationConformance` and `registerMergeConformance`; every app reads the example, the themes and the merge there.
- `npm run depcruise` holds the folder rules: every folder of the renderer's `src` stands in a layer and is reached through its `index.ts`.
- CI is green, which `ci-ok` sums up: lint, format, depcruise, pin check, unit tests,
  `test:browser` with zero skips and zero advisories of the contract kit and the merge cases,
  `test:e2e` with the shell kit on every host, the production webview bundle under the webview CSP
  and the built plugin under Orca's frame policy included, the web app's `check:build`, the VS Code
  smoke test on the newest stable VS Code and the `engines.vscode` floor, and the Orca smoke test
  on the newest Orca and the `engines.orca` floor.
- `npm run test:vscode:docker` passes on the newest stable VS Code and the `engines.vscode` floor:
  edit, save, undo and VS Code's four default themes in a real VS Code
  ([shell](references/shell.md#the-vs-code-smoke-test)).
- `npm run test:orca:docker` passes: Orca's validate and check, the load and the editor in both
  of Orca's themes in a real Orca ([shell](references/shell.md#the-orca-smoke-test)).
- The renderer's `meta.apiVersion` is the pinned `MODELER_API_VERSION`, the factories accept the
  1.2 options `freeArea`, `fitOnImport` and `undoRedoKeys`, both mounts report
  `contentBounds()` (1.3), which the apps and Design IQ fit to, and the canvas acts on a key only
  while it holds the focus (1.4).
- An accepted import ends a running gesture the way Escape does, while an armed palette tool and a
  hand-tool pan run on, and an import called during a user's action (a drop, the start of a drag,
  a keyboard create, a label commit, a key's command, an undo or a redo, with the steps they
  schedule for later) waits until the action has finished; both mounts expose `interaction` and
  `appearance`, whose `themes` is the renderer's one `THEMES` constant that both apps read (1.5 and
  1.6, [contract](references/contract.md#gestures)).
- Neither app has chrome of its own: menu, palette skin, zoom, keys, problems, status, empty state,
  toasts and the shortcuts dialog come from the shell, and the menu content and the shortcut rows
  come from the renderer.
- Both IDE apps mount one `IdeEditorDefinition` of `apps/ide-editor` with `mountIdeEditor`:
  the extension syncs the document through the shell's document plumbing, `registerModelerEditor`
  in the extension host and `vsCodeEditorHost` in the webview, and the Orca editor through
  `orcaEditorHost` with the notation's merge, with no writer, echo filter or import queue of their
  own ([shell](references/shell.md#the-ide-hosts-vs-code-and-orca)).
- The PNG export is the shell's `svgToPng` (`@miragon/modeler-shell/export`): Geist inside the
  picture and the background of guide §10.7, in both apps, with no rasteriser of their own.
- The extension creates a diagram natively (guide §13.5): "New Empty Diagram" and "New Diagram
  from Example" as commands, in File › New File… and in the walkthrough, whose steps are New,
  Example and Source to the side; "Open Source to the Side" and "Open Diagram to the Side" in the
  editor titles ([shell](references/shell.md#the-ide-hosts-vs-code-and-orca)).
- The extension's save dialogs and their notifications are the shell's: `registerNewDocumentCommand`
  for both new-diagram commands and `exportToFile` for the PNG and SVG export, with no dialog,
  write or notification text of its own ([shell](references/shell.md#the-ide-hosts-vs-code-and-orca)).
- brand-lint reports no hard finding with the template's `.miragon/brand.json`
  ([design system](references/design-system.md#brand-lint)).
- A VSIX packages (`npx vsce package --no-dependencies`) and `npm publish --dry-run` packs every
  library with `dist` only.
- `AGENTS.md` describes the notation's packages, its DSL and anything the template did not have.

The contract and the shell document their API in their own READMEs ([api], [shell],
[shell API][shell-api], [implementation notes][notes]); this skill tells you what to build and
where it bites, and links there for every signature.

[api]: https://github.com/Miragon/modeler-suite/blob/main/packages/api/README.md
[shell]: https://github.com/Miragon/modeler-suite/blob/main/packages/shell/README.md
[shell-api]: https://github.com/Miragon/modeler-suite/blob/main/packages/shell/API.md
[notes]: https://github.com/Miragon/modeler-suite/blob/main/docs/shell/implementation-notes.md
[es]: https://github.com/Miragon/modeler-suite/tree/main/modelers/event-storming
[vc]: https://github.com/Miragon/modeler-suite/tree/main/modelers/value-chain
[tt]: https://github.com/Miragon/modeler-suite/tree/main/modelers/team-topologies
[cm]: https://github.com/Miragon/modeler-suite/tree/main/modelers/context-maps
[wardley]: https://github.com/Miragon/modeler-suite/tree/main/modelers/wardley-maps
[bmc]: https://github.com/Miragon/modeler-suite/tree/main/modelers/business-model-canvas
[c4]: https://github.com/Miragon/modeler-suite/tree/main/modelers/c4
[kit]: https://github.com/Miragon/modeler-suite/blob/main/packages/diagram-js/README.md
[rules]: https://github.com/Miragon/modeler-suite/blob/main/docs/architecture/rules.md

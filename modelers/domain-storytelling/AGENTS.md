# AGENTS.md

Domain Storytelling for the Miragon modeler suite: the renderer is
[egon-core](https://github.com/Miragon/egon-core) (GPL-3.0-or-later, Miragon's standalone core of
egon.io, on diagram-js), consumed through `egon-core/collaborative` and `egon-core/style.css` in the
renderer and through `egon-core/document` (no diagram-js, no DOM) in the schema model. The suite wraps
it in `packages/renderer` and puts the shell around it. The
file is `.egn` (EGN 4.0.0 JSON; egon-core also reads egon.io's legacy DST JSON), `meta.notation`
is `domain-story`.

This modeler is `modelers/domain-storytelling` in the suite. The suite's
[`AGENTS.md`](../../AGENTS.md) holds the rules for every modeler; this file adds what is special
here. Run its scripts from the repository root as `npm run domain-storytelling <script>`.

**Status: in progress and held back** (`HELD_BACK` in `.github/scripts/release-plan.mjs`): a
release tags its components and publishes nothing of it.

## Licence

This folder is **GPL-3.0-or-later** (its own [LICENSE](LICENSE), `"license"` in every
`package.json`), the rest of the suite MIT. The board does not carry it (`NOT_ON_THE_BOARD` in
`modelers/board/apps/editors/build/aliases.mjs`, and the board's dependency-cruiser rule
`no-gpl-modeler`). The web app states the licence in its JSON-LD through `license` in
`modelerSuite.listing`, and its build writes `LICENSE.txt` and `THIRD_PARTY_NOTICES.txt` beside
the page. The notices are `apps/webapp/THIRD_PARTY_NOTICES.md`, which `npm run notices -w
apps/webapp` writes from the page's module graph as the extension's script does for the VSIX: every
package the page bundles (egon-core's runtime dependencies among them), egon-core's own notices
(its `dist/THIRD_PARTY_NOTICES.txt`, complete since 0.7.0,
[egon-core#458](https://github.com/Miragon/egon-core/issues/458)), the Material Icons of the catalogue and the Lucide icons the shell
and the renderer's stylesheet copy; `notices.sync.test.ts` keeps it fresh and
`check:build` checks the licence and the notices in the build. Without a `netlify.toml` the web app is deployed nowhere: the release
and the pull request previews deploy only the web app of a modeler that has one.

## Packages

Every workspace is `private`: a package that depends on a GitHub archive must not be published.
The packages export their TypeScript source (`"exports": { ".": "./src/index.ts" }`), have no
`dist`, and `build` is a type check; the apps bundle them from source (aliases in
`apps/webapp/vite.config.ts`, `apps/ide-editor/esbuild.mjs` and the `paths` of each tsconfig).

| Workspace               | Name                                        | DOM |
| ----------------------- | ------------------------------------------- | --- |
| `packages/schema-model` | `@miragon/domain-storytelling-schema-model` | no  |
| `packages/renderer`     | `@miragon/domain-storytelling-renderer`     | yes |
| `apps/ide-editor`       | `domain-storytelling-ide-editor`            | yes |
| `apps/vscode`           | `domain-storytelling-modeler` (extension)   | yes |
| `apps/webapp`           | `@miragon/domain-storytelling-webapp`       | yes |
| `e2e`                   | `@miragon/domain-storytelling-e2e`          | yes |

**DOM boundary (P1):** `schema-model` (`modelerSuite.domFreePackages`) never imports diagram-js,
DOM libraries or egon-core but for its entry `egon-core/document`, and never uses `window` /
`document`. `egon-core/document` loads in plain Node: it imports nothing but its own chunks and
`@miragon/modeler-api`. Oxlint and dependency-cruiser enforce it. For egon-core both have a rule of
this modeler: `domFreeRestrictedImports` in `oxlint.config.ts` (every entry but `egon-core/document`;
the preset adds it to its own `no-restricted-imports` lists of the DOM-free packages, since a list
of the modeler's own would replace them) and `dom-free-no-egon-core` in `.dependency-cruiser.cjs`
(every file of egon-core but `dist/document.js` and its `.d.ts`). `test/modeler-boundaries.test.ts`
at the root pins both, both ways.

## The `.egn` file (`packages/schema-model`)

egon-core writes, reads and checks the text, also without a canvas (`egon-core/document`); the
schema model puts what a host needs around it:

- `EGN_SUFFIX`, `EGN_VERSION` (`4.0.0`), `STARTER_ICON_SET` (egon.io's nine, its name `default`
  included: Person, Group, System; Document, Folder, Call, Email, Conversation, Info).
- `ICON_CATALOGUE` (`src/icons/`): 100 icons for actors and work objects, the starter icons first,
  each with a name, the words a search finds it by and its artwork. They are Material Icons of the
  filled style (Apache-2.0, `@material-design-icons/svg`, a devDependency only), copied unchanged,
  which `icon-catalogue.sync.test.ts` compares byte for byte. **Filled, never drawn with lines:**
  egon-core paints an icon by its `fill` alone, so an icon of strokes, such as Lucide's, becomes a
  blob on the canvas while the palette still shows its lines
  ([egon-core#509](https://github.com/Miragon/egon-core/issues/509)). An icon egon.io has too bears
  egon.io's name, with the same picture, so a story opens there with the same icons; a new name has
  hyphens for spaces, since egon.io takes white space out of an element's icon name.
  `withExampleInserted` adds only the icons the example draws with, so a palette the user chose
  stays as it is.
- `newModelText(title)` (`NewDomainStory`: the title folded to one line, then egon-core's
  `newStoryDocumentText`), `EMPTY_DOCUMENT` (`newModelText("")`, also what a blank file imports as)
  and `EXAMPLE_DOCUMENT` (`CinemaTicketExample.text`, "Buying a cinema ticket",
  `example/buying-a-cinema-ticket.egn`): the canonical bytes egon-core's `exportText()` writes for
  them, so a new file is not dirty once the editor has loaded it.
  `canonical-texts.sync.browser.test.ts` in the renderer pins that.
  `new CinemaTicketExample(text).withExampleInserted()` is "Insert example".
- `STORY_SCOPE_FIELDS` (`story-scope.ts`): the scope's fields and values as "Story properties…"
  offers them, in egon.io's words. A file may hold a value that is not listed.
- `./notation` (`domainStorytellingNotation`): the contract's `NotationDescriptor`, what a host
  without the canvas knows of the notation (id `domain-story`, the names, `.egn`, the themes
  `["light"]`, the example, `newModelText`, `withExampleInserted`, the findings), with egon-core's
  `mergeDomainStoryText` as `merge` and an outline of the suite's own (`StoryReading` in
  `src/notation/story-reading.ts`: the story's title, description and scope, its actors, work
  objects, activities as sentences in sequence order, groups and annotations; empty for a text the
  import refuses). `StoryContent` reads the elements of every shape egon.io wrote, a document
  written as JSON text included, and `SequenceNumbers` numbers the activities as egon-core's
  import repairs them (`repairSequenceNumbers`), so the outline tells what the canvas shows.
  `StoryReading.sentences()` gives the sentences with their numbers, which the replay announces.
  `notation.conformance.test.ts` binds the contract's notation kit with no skip. The hosts read
  their themes, example and findings here, never from the renderer.
- `documentProblems(text)` for VS Code's Problems view, the web app's open check and problems list,
  and the IDE editor's Insert example: egon-core's `checkStoryDocumentText`, the one reason its
  import refuses
  the text (it stops at the first), as an error with egon-core's message at the place its `path`
  names (`DocumentPlaces`: the value, the object that lacks a field, the string that holds a level
  written as JSON text, the first line for the whole text), under a code from the suite's
  vocabulary (`RefusalCode`; `DOCUMENT_PROBLEM_CODES`, each described in
  [the schema model's README](packages/schema-model/README.md#finding-codes)). egon-core takes any
  version; one past EGN 4.0.0 is the suite's own warning `version-unknown`. A blank text has no
  finding. `problems.sync.browser.test.ts` in the renderer imports `REFUSED_TEXTS` (one text per
  refusal reason) and `TAKEN_EDGE_TEXTS` through the real import and fails on any text the two
  judge differently.
- **What an import loses is a warning.** egon-core opens a damaged story and leaves out what it
  cannot draw, and the next save writes the story without it: an activity or annotation link whose
  source or target is no element (`connection-end-not-found`), a `parent` that names no group or
  puts a group in itself, a sequence number out of range, and what stands beside the story an older
  format states (`value-ignored`). egon-core reports only the dropped connections, in `importText`'s
  `warnings`, which no host reads: the findings come from `ImportLosses`, at their place in the text,
  over `StoryElements` (which ends and groups resolve) and `SequenceNumbers`, both of which the
  outline reads too. The same browser test holds them to what a real import and its export lose,
  in every shape egon.io wrote (`LOSSY_STORIES`). The hosts do as Team Topologies does with a
  connector it drops: the story opens, the Problems view or the web app's problems list names the
  loss, opening writes nothing, and in VS Code the undo of the first change brings it back
  (`document-sync.spec.ts`). One loss has no finding: artwork egon-core's sanitizer removes in full
  becomes an empty icon, which only a DOM can tell.

## Renderer architecture (`packages/renderer`)

The suite writes no notation code: `src/collaborative/client.ts` wraps egon-core's
`createCollaborativeModeler` and `createCollaborativeViewer` for the contract and the shell.

- `createCollaborativeModeler(options?)` takes the contract's options plus `additionalModules`
  (instantiated in every editor session egon-core builds, after the wrapper's own). It attaches
  egon-core at once to its own container (`div.domain-storytelling`, `CONTAINER_CLASS`), so
  `diagram.get` works before a host places it; a host calls `attachTo(host)` once or moves
  `diagram.container` itself.
- `diagram.get(name)` reaches the **live** session's injector, read anew per call
  (`live-session.ts`: the newest session whose `editorSessionPurpose.current` is `"live"`):
  egon-core builds other sessions for an import's rehearsal and for visual exports. Its services
  come as they are: egon-core fires `import.render.start` and `import.done` on the live session,
  which `connectDiagramJs` syncs the empty hint and the viewport on, and counts a view change
  through the session's `canvas` or `zoomScroll` as the host's, so the shell's zoom and fit keep an
  open label editor open while the user's own wheel and pan commit it.
- `importText` maps a blank text to `EMPTY_DOCUMENT`: egon-core refuses a blank text, since a file
  is blank for a moment while a program rewrites it. What the user copied outlives an import (a VS
  Code undo, redo, revert or a peer's edit), and a paste that needs an icon the shown story has no
  artwork for draws nothing (egon-core#469, ADR ICO-7).
- egon-core's version banner (`domainStoryVersionBanner`) is replaced by a no-op: the chrome is the
  shell's.
- Read-only lock: egon-core's `setReadOnly(boolean)` and `isReadOnly()`, passed through; the IDE
  editor's `setCanvasReadOnly` calls it (the shell shows the marks and their delay). It holds
  across every import; selection, lasso, hand, copy, zoom and pan stay. egon-core's palette acts on
  a locked story only for its own entries, so `StoryPaletteTools` lets a click on the Hand entry
  through itself until egon-core offers that entry
  ([egon-core#498](https://github.com/Miragon/egon-core/issues/498)).
- The palette: egon-core places an element whose entry is clicked without a pointer (Enter or
  Space) at the free area's centre, selects it and opens its label editor, as one undo step; a
  second one lands 20 units down and right, where guide §5.5 says 24
  ([egon-core#497](https://github.com/Miragon/egon-core/issues/497)). `StoryPaletteTools.ts` adds
  the Hand entry (egon-core binds H but offers no entry; its glyph is Lucide's `hand`, drawn as
  egon-core draws its tool glyphs, `icon-domain-story-hand-tool` in the stylesheet), puts the tools
  first with their titles and keys, names what creates an element plainly ("Person", not "Create
  Person"; the frame is "Group frame", beside the actor "Group") and drops egon-core's separator entries, since the shell's skin draws the line between two
  groups. `StoryPaletteScroll.ts` lets a palette wider than its host take the wheel, which diagram-js would give to the canvas, marks the ends that hide entries
  (`data-hidden-entries`, the fades in the stylesheet) and brings an entry the keyboard reaches
  clear of the fades.
- The context pad (`src/context-pad/`): egon-core's entries, with "Delete" for its "Remove". A provider after egon-core's renames the titles and changes no action. The kit's
  `ContextPadPlacement` keeps the pad inside the shell's free area (`options.freeArea`). A pad with
  19 or more icons stands in three columns and scrolls (the stylesheet), and `StoryContextPadScroll`
  gives such a pad the wheel.
- The label editor (`src/label-editor/`): `StorySuggestions` keeps the name the arrow keys chose in
  sight and gives the list the wheel, since egon-core's list has neither a height nor a scroll of
  its own. It goes with egon-core#501, as the list's height in the interim sheet does.
- The typeface (`src/typography/`): the labels are in Geist, on the canvas, in the label editor and
  in the exports, through egon-core's service `config.textRenderer` (an SVG names the family and
  carries no font, as in every modeler; the PNG gets Geist from the shell). `StoryFontRedraw` draws
  the story again when a font has loaded, since egon-core wraps by measured widths.
  `CentredActivityLabels` anchors the label of a horizontal activity at the middle of its line, which
  egon-core estimates in Arial widths. It wraps the renderer's `drawConnection` instead of
  listening to `render.connection`, an event egon-core relies on.
- The arrow keys (`src/keyboard/`) move the selection by 1 unit, with Shift by 10 (`StoryArrowKeys`
  on diagram-js's `keyboard-move-selection`), each press one undo step; Cmd/Ctrl and an arrow move
  the canvas. An activity moves only with its ends: moved by itself, it would be laid out again and
  lose the bends the user drew.
- `createCollaborativeViewer` is egon-core's viewer: `meta.editable === false`, read-only for good,
  no palette or context pad. `appearance` (the kit's `appearanceSurface`, which egon-core does not
  offer) gives the notation's themes (`["light"]`), so the contract kit's appearance and viewer
  cases run.
- `diagramMenu` and `diagramShortcuts` (`src/diagram-menu/`) are structural mirrors of the shell's
  types (`menu-entries.ts`); the renderer never imports the shell. The Model group is
  `ModelEntries` (`model-entries.ts`), one member of `DiagramModelActions` per entry: a new entry
  goes there, and each app hands in its action.
- "Story properties…" (`src/story-properties/`): title, description and the three scope values, each
  of them optional. egon-core has no API for them
  ([egon-core#507](https://github.com/Miragon/egon-core/issues/507)), so
  `StoryPropertiesModeling` (the service `storyPropertiesModeling` of every session) runs a command
  on the session's own command stack, and its handler writes through egon-core's internal service
  `domainStoryPropertiesService`, by name. So Apply is one undo step and one content change, the
  lock refuses it, and the version and the unknown fields stay. Values that did not change add no
  step, and a control nobody touched gives back what the file holds (a title with a line break, a
  description with CR LF, a scope value the editor does not know). A story whose last scope value
  goes states no scope, unless its scope has unknown fields.
  `story-properties.sync.browser.test.ts` fails when egon-core renames the service, one of its
  methods or a scope value.
  `modeler.storyProperties()` reads them (the web app's tab title, download names and `isBlank`),
  `modeler.showStoryProperties({ container, openDialog })` opens the dialog on the shell's.
- "Icons…" (`src/story-icons/`): the palette's actors and work objects, edited in a draft
  (`IconDraft`) and written by Apply (`StoryIconSet`) icon by icon, with `removeIcon`, `addIcon` and
  `setIconOrder`. **Never with `loadIcons`:** egon-core takes such a set for the host's own choice and
  gives it to every later story without an icon set (its ADR ICO-7). `ContentChanges`
  (`src/collaborative/content-changes.ts`) tells the host of the whole Apply as one content change.
  **egon-core keeps no icon edit in its history:** the canvas's undo does not take it back, in VS Code
  the document's undo does. So the web app's canvas reports each content change to the shell
  (`chrome.contentChanged()`), which withdraws the offer to undo a replaced story: the undo key would
  otherwise bring back the old story and drop the icons. One rest stays
  ([egon-core#512](https://github.com/Miragon/egon-core/issues/512)): egon-core keeps artwork
  added to a client until the client goes, so an element whose icon had no artwork in the file still
  has it after VS Code's undo, and the next save writes it. An icon in use can leave the palette
  and stays on the canvas; the file has no field for that, so it is back in the palette when the
  story is opened again (egon-core's ADR ICO-4). egon-core shares artwork by name, over both lists, so `IconDraft` never changes the artwork of a name the story draws with, and an own
  icon needs a name nothing has artwork for yet. A name that an element uses and the file has no
  artwork for is free: `addIcon` then draws the element. egon-core refreshes the palette; `StoryIconSet` builds an open context pad again, which has an entry per icon
  ([egon-core#511](https://github.com/Miragon/egon-core/issues/511)).
  The user's own SVG (`OwnIconFile`: an SVG that can be read, at most 100 kB, not left empty) goes
  through egon-core's internal service `domainStoryIconSanitizer`, by name, since egon-core has no
  API that tells what it leaves of an icon or how the canvas draws it
  ([egon-core#514](https://github.com/Miragon/egon-core/issues/514)).
  `StoryIconSet.sync.browser.test.ts` fails when that service, its empty artwork or its painting
  changes, or when the sanitizer changes a byte of the catalogue.
  `modeler.showStoryIcons({ container, openDialog })` opens the dialog on the shell's.
- "Replay story" (`src/replay/`, `modeler.replay`): egon-core's headless replay (`extensions`) with
  a bar on the canvas, in both hosts, the viewer included, also on a read-only story. `StoryReplay`
  starts, follows and ends it, `ReplayBar` is the bar, `ReplayKeys` its keys, `ReplayViewport` the
  view. The host's chrome comes in structurally (`ReplayChrome`, a shell handle fits). egon-core's
  collaborative client reports no `replay.changed`: every command, undo and redo ends a replay, so
  the bar reads the state after the session's `commandStack.changed`, behind egon-core's own
  listener, and `StoryMount` has it read again after each import, refused ones too. Its keys are
  taken in the capture phase, on the bar and on the canvas, or an arrow would move the selection,
  and that command would end the replay. The bar stands on the lower inset of the shell's free
  area, above whatever the bottom row holds at that width and above the shell's toasts (`ToastStack`), at
  z-index 100. egon-core hides what is not told yet and leaves it selectable, so `ReplaySelection`
  drops hidden elements from every selection: Delete after Select all would remove them unseen
  ([egon-core#513](https://github.com/Miragon/egon-core/issues/513)). A sentence outside the
  free area moves the view through the session's own `canvas`, at the same zoom unless it is too
  large. The announcement is the schema model's sentence (`StoryReading.sentences`), in a live
  region that stays in the container. The menu's entry is a toggle, as Wardley Maps' explore mode:
  the shell's `focusHandBack` law hands the focus of an `action` to the canvas, and the replay's
  goes to its bar. It is disabled for a story without a numbered activity.
- The dialogs (`src/dialogs/`): `DialogForm` (labelled fields, Cancel and Apply, which stay in
  sight while the form scrolls, look in `src/style/dialogs.css`) and `DialogSlot`, the mount's one dialog at a time. It closes after an
  import, on the lock and with the modeler, in `StoryMount`, which stays while egon-core may
  replace the session.
- The CSS entry is `@miragon/domain-storytelling-renderer/style.css`
  (`src/style/domain-storytelling.css`): the vendored tokens, egon-core's `style.css`, the interim
  sheet below, the forms of the dialogs (`dialogs.css`, `story-icons.css`), the bar of the replay (`replay.css`), the
  dot grid (a still background of the container, never in an export), the context pad, the "Change
  icon" menu, the hand tool's glyph, and the mapping of diagram-js's colours onto the `--cd-ui-*`
  roles. The apps alias that subpath before the package itself (esbuild would otherwise append it to
  the index alias).

`src/style/egon-core-look.interim.css` holds every rule against a look egon-core 0.7.0 fixes in its
code: the activity popup, the color picker, the label editor's box and its suggestions, and the
number of the sentence a replay tells, which egon-core paints white on white
([egon-core#506](https://github.com/Miragon/egon-core/issues/506); that rule goes with it). Inline
styles need its `!important`. The color picker hangs on the page's `<body>`; the tokens stand on
`:root`, so the roles reach it there, in the page's own mode. The whole file goes with
[egon-core#501](https://github.com/Miragon/egon-core/issues/501), and so do the
`config.textRenderer` service and `CentredActivityLabels`. `theme.sync.test.ts` keeps such rules out
of the main stylesheet. What the popup lacks beyond its look (names, its place) is
[egon-core#502](https://github.com/Miragon/egon-core/issues/502) and not worked around.

The wrapper's workarounds each have an issue in egon-core, and go with the release that brings it,
keeping the test that shows it: the Hand entry under the lock (egon-core#498), the look and the suggestions' scrolling
(egon-core#501), the replay's number (egon-core#506) and its hidden elements (egon-core#513), the story's properties
through egon-core's internal service (egon-core#507), the context pad built again after an icon edit
(egon-core#511) and the icon preview through the internal sanitizer (egon-core#514).
Since egon-core 0.7.0 the import events (egon-core#462), host view changes that keep an open interaction open
(#463), the activity popup under the lock (#464), the read-only lock and the viewer (#460),
keyboard creation (#467), the live editor session (#468), and for the schema model the merge
(#461), the new story's text (#465) and the import's checks as data (#466) are egon-core's. The
no-op version banner stays: the chrome is the shell's. No module of the wrapper stops an event
egon-core relies on: egon-core ignores such a stop and reports it through `reportError` (its ADR
ARC-10), which the browser tests' `mounts` record and most suites fail on. egon-core names an
icon's class `egon-icon-<name>` and a built-in glyph's `icon-domain-story-<glyph>`; the stylesheet
colours both, and `palette-icons.sync.browser.test.ts` pins the names.

## Architecture

The modeler follows the suite's [architecture rules](../../docs/architecture/rules.md). What it
looks like:

- Every function has an owner (C11): the schema model's check is a `StoryDocumentCheck` with
  `RefusalCode`, `ImportLosses`, `DocumentPlaces` and `FindingText`, its outline a `StoryReading`
  with `StoryOutline` and `StorySentences` (which the replay announces too), both over
  `StoryContent`, `StoryElements` and `SequenceNumbers`; the renderer's mount is a `StoryMount`
  (`client.ts`), its sessions `LiveSessions`.
- The renderer builds on `@miragon/modeler-diagram-js` (the appearance surface, the shortcut chips).
  Its folders stand in layers, named in [`.dependency-cruiser.cjs`](.dependency-cruiser.cjs): theme
  ← palette, context pad, keyboard, label editor, typography, the diagram menu and the dialogs ← the
  story's properties, its icons, the replay ← collaborative.
- The web app is the shell's `startWebModeler` around a `StoryCanvas`
  (`apps/webapp/src/story-canvas.ts`), with a `BrowserDocumentStore` and a `StoryLinkCodec`; the
  extension's diagnostics are the shell's `NotationDiagnostics` (`StoryDiagnostics`), its commands
  `new DiagramCommands(editors).register()`, its editor `new DiagramEditor(context).register()`.
- The e2e suite runs on the shell's test pages and page objects (`WebAppPage`,
  `VsCodeWebviewPage`, `VsCodeWebviewTestPage`, `ShippedWebview`, `LabelEditor`,
  `ShortcutsDialog`) and `tooling/playwright.mjs`.
- Every test is named after its file (T1); drift tests end in `.sync.test.ts` or
  `.sync.browser.test.ts`, the merge kit's in `.conformance.browser.test.ts`.

## The VS Code extension replaces "Egon.io"

`apps/vscode` opens `*.egn` with `"priority": "default"` (the owner's decision, pinned by
`contributions.sync.test.ts`): it takes the place of Miragon's published extension Egon.io
(`miragon-gmbh.egon-vscode-extension`, 0.3.0), which claims the same pattern with the same priority
under the view type `egon.io`. VS Code has no order between two defaults of one pattern: it opens
the one registered first, warns "There are multiple default editors available for the resource."
with **Configure Default** and **Keep …**, and asks no more once either was chosen or the warning
closed (`editorResolverService.ts`). An entry of `workbench.editorAssociations` wins over both; one
that names the uninstalled editor opens the file as text (VS Code 1.151). The extension's
[README](apps/vscode/README.md#coming-from-the-egonio-extension) tells users to uninstall the old
one. Its manifest has no command, setting or key binding, so nothing of those is lost. What its
users lose: SVG files under `.egon/icons/actors` and `.egon/icons/work-objects`, which it added to
the palette and wrote into the stories as they changed (icons a story already holds stay in it, and
"Icons…" adds an SVG file to one story), the minimap, and VS Code before 1.96 (the old one ran from
1.76).
What has to happen when the hold ends is in
[CI and releases](../../docs/ci-and-releases.md#domain-storytelling-replaces-the-egonio-extension).

## Dependencies

egon-core is pinned by the URL of its release archive (0.7.0) in `packages/renderer` and
`packages/schema-model`, the two workspaces that import it; see [the rule](.claude/rules/package-json-fixed-versions.md). It brings
`diagram-js` 15.30.1, `didi` 12.0.0 and `@miragon/modeler-api` 2.1.0 as plain dependencies, which
npm dedupes with the suite's while they match. A diagram-js or didi bump needs an egon-core
release that follows it; a contract bump does not, as egon-core's copy of the contract may sit
beside the suite's until it follows (see [the rule](.claude/rules/package-json-fixed-versions.md)). The
suite's `min-release-age` does not reach the URL; egon-core holds itself to the same 7-day age
gate, allowed install scripts and Dependabot cooldown instead (its ADR ENG-1, [egon-core#471](https://github.com/Miragon/egon-core/pull/471)).

## Design system

`packages/renderer/src/theme/` vendors `cd-tokens.generated.css` and `.json` byte for byte (entries
in `.miragon/brand-assets.yaml` and `.sha256`), no `cd-canvas.css`: the board's tests count those.
The renderer's own stylesheet does not live under `src/assets/` for the same reason.

## Tests

- `npm run domain-storytelling test`: the schema model (`newModelText`, the example,
  `documentProblems`, the outline, and the contract's notation kit in
  `notation.conformance.test.ts`), the renderer's menu and the token drift `theme.sync.test.ts` (no colour
  literal, roles only, the vendored tokens' checksums), and the apps' unit tests; in
  `apps/vscode/test/` the drift tests `tokens.sync.test.ts` (the vendored tokens against the shell's sizes) and
  `menu.sync.test.ts` (the renderer's menu against the shell's types), and `notices.sync.test.ts`
  (`THIRD_PARTY_NOTICES.md` is not stale), as `apps/webapp/test/notices.sync.test.ts` for the
  web app's.
- `npm run domain-storytelling test:browser`: Chromium. `conformance.browser.test.ts` runs the
  contract's kit with no skip and no pinned exception (`onSkip` and `onAdvisory` throw), the
  appearance and viewer cases included. The other suites cover the canonical texts, merge,
  `documentProblems` against the real import, and in `client.browser.test.ts` keyboard creation,
  the read-only lock, the live `diagram`, the host view and import events, the import after a copy
  (egon-core#394) and the clipboard across an import (egon-core#469), and that egon-core reports
  nothing through `reportError` from import to destroy; the group membership of egon-core#395
  and the merge of egon-core#396, the palette's entries (`StoryPaletteTools.browser.test.ts`), its
  scrolling and its icon classes, the context pad (its words, its height and place), the arrow keys, the label
  editor's suggestions, the centred labels, the redraw once Geist has
  loaded, the story's properties (`StoryPropertiesModeling`, `StoryPropertiesDialog`, their
  drift test, and in `client.browser.test.ts` what closes the dialog), its icons
  (`StoryIconsDialog`, `OwnIconFile`, `StoryIconSet.sync`), and the replay: its bar, what
  ends it, its keys, its view, its place above the toasts and what can be selected
  (`StoryReplay.browser.test.ts`).
- `npm run domain-storytelling test:e2e`: Playwright in `e2e/`, projects `webapp` (port `E2E_PORT`,
  default 5185) and `vscode-webview` (`E2E_WEBVIEW_PORT`, default 5195): the shell's kit on both
  hosts (`csp` on the shipped production bundle), the document both ways in VS Code and a copy that
  survives VS Code's undo (`document-sync.spec.ts`) and the webview's exports
  (`vscode/webview.spec.ts`), and in the web app opening a file (a blank one, egon.io's older DST
  format as `.dst` and `.egn`, a refused one: `open-file.spec.ts`), the exports and the EGN round
  trip (`export-roundtrip.spec.ts`), Share (`webapp-share.spec.ts`), the suite's look over
  egon-core's (`webapp-look.spec.ts`), "Story properties…" (`webapp-story-properties.spec.ts`, in
  the webview `vscode/story-properties.spec.ts`), "Icons…" (`webapp-story-icons.spec.ts`,
  `vscode/story-icons.spec.ts`, there also on the shipped bundle under its CSP), "Replay story" and the bar's distance to the
  chrome from 390 px on (`webapp-replay.spec.ts`, `vscode/replay.spec.ts`), and the focus a chrome
  control hands back (`webapp-focus-hand-back.spec.ts`). `webapp-webkit` runs Share, the focus and
  the replay specs in WebKit.
- `npm run test:vscode:docker -w @miragon/domain-storytelling-modeler-workspace`: the packed
  extension in a real VS Code in a Linux container, with the smoke test's default edit. Never
  `test:vscode` on macOS.

## Ports

Web app dev server 5185, e2e webview test page 5195.

## Not here yet

`apps/orca` and `apps/confluence` (C4 has neither): follow-ups once the modeler is public. No
`docs/` folder (demo, screenshots), `netlify.toml`, docs-site page, Claude plugin or
extension-pack entry while it is held back: the pack still carries the Egon.io extension it
[replaces](#the-vs-code-extension-replaces-egonio). The extension's icons and the web app's favicon are
placeholders until the brand has an icon for this notation.

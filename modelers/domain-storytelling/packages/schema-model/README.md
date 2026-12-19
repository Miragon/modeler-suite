# @miragon/domain-storytelling-schema-model

The DOM-free core of the [Domain Storytelling Modeler](../../README.md): what a host knows of an
`.egn` file without a canvas. egon-core writes and reads the text; this package knows it well
enough for new files, the example and the findings of VS Code's Problems view. Private to the
suite: the modeler's apps bundle it from source, and it is not published to npm. GPL-3.0-or-later,
like the whole modeler folder.

| Export                                             | Purpose                                                                                                        |
| -------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `EGN_SUFFIX`, `EGN_VERSION`, `STARTER_ICON_SET`    | `.egn`, the EGN version egon-core writes (`4.0.0`), the icon set a new story starts with (Person and Document) |
| `newModelText(title)`, `EMPTY_DOCUMENT`            | The bytes egon-core's export writes for a new story, so a new file is not dirty once the editor has loaded it  |
| `EXAMPLE_DOCUMENT`, `CinemaTicketExample`          | "Buying a cinema ticket", and `withExampleInserted()` for Insert example                                       |
| `documentProblems(text)`, `DOCUMENT_PROBLEM_CODES` | What keeps a text from opening, at its spot, with a code per finding (below)                                   |
| `domainStorytellingNotation` (`./notation`)        | The contract's `NotationDescriptor` but for `merge` and `outline`, which egon-core holds                       |

Plain TypeScript with no diagram-js, no DOM and no egon-core: Oxlint and dependency-cruiser keep it
so.

## Finding codes

Each finding of `documentProblems` carries a `code`, `<subject>-<problem>`; hosts switch on it, the
message may be reworded. `DOCUMENT_PROBLEM_CODES` lists all of them. Every finding is an error,
which means egon-core's import refuses the text, except `version-unknown`, a warning.

| Code                           | The finding                                                                                              |
| ------------------------------ | -------------------------------------------------------------------------------------------------------- |
| `json-unreadable`              | the text is no JSON, or JSON with comments or trailing commas                                            |
| `document-unreadable`          | the JSON is neither an object nor a list of elements                                                     |
| `value-nesting-outside-limits` | an object or list more than 1,000 levels deep, a level written as JSON text counted from level 2         |
| `story-missing`                | an object with neither `domainStory` nor the legacy `dst`                                                |
| `story-unreadable`             | a `domainStory` or `dst` that is neither a story object nor a list of elements, or JSON text of none     |
| `elements-missing`             | a story object without its `businessObjects` list                                                        |
| `version-unreadable`           | a version that is no text                                                                                |
| `version-unknown`              | a version newer than the one egon-core writes, or no version number (a warning)                          |
| `title-unreadable`             | a title that is no text                                                                                  |
| `description-unreadable`       | a description, or a legacy `info`, that is no text                                                       |
| `scope-unreadable`             | a scope that is no object, or one of its fields that is no text                                          |
| `icon-set-unreadable`          | an icon set, its name, its actors or work objects, or the legacy `domain` text, that does not read       |
| `element-unreadable`           | an element that is no object                                                                             |
| `id-missing`                   | an element without an id, or with an empty one                                                           |
| `id-duplicate`                 | an id used twice                                                                                         |
| `id-reserved`                  | an id the canvas keeps for itself (`__implicitroot…`) or one every JavaScript object has (`constructor`) |
| `type-missing`                 | an element without a type                                                                                |
| `type-unknown`                 | a type that is no element of a domain story                                                              |
| `property-unreadable`          | an element field of the wrong kind: `name`, `text`, `pickedColor`, `parent`, `children`, `number`, …     |
| `position-unreadable`          | a shape whose `x` or `y` is no finite number                                                             |
| `position-outside-limits`      | a shape whose `x` or `y` lies past a 32-bit float (about ±3.4e38), which the canvas cannot place         |
| `size-unreadable`              | a `width` or `height` that is no number above 0, an annotation's legacy height included                  |
| `source-missing`               | an activity or connection without a source                                                               |
| `target-missing`               | an activity or connection without a target                                                               |
| `waypoints-unreadable`         | an activity or connection between two shapes with fewer than two waypoints, or one that is no point      |
| `group-nesting-outside-limits` | a group nested more than 1,000 deep, by egon-core's own nesting rules                                    |

`problems.sync.browser.test.ts` in the renderer holds these findings to egon-core's import: a text
it refuses has an error, a text it takes has none.

Architecture and tests: [`CLAUDE.md`](../../CLAUDE.md).

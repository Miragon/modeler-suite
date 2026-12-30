# @miragon/domain-storytelling-schema-model

The DOM-free core of the [Domain Storytelling Modeler](../../README.md): what a host knows of an
`.egn` file without a canvas. egon-core writes and reads the text; this package takes what it
needs from egon-core's `egon-core/document` entry, which needs no diagram-js and no DOM, for new
files, the example, the merge, the outline and the findings of VS Code's Problems view. Private to
the suite: the modeler's apps bundle it from source, and it is not published to npm.
GPL-3.0-or-later, like the whole modeler folder.

| Export                                             | Purpose                                                                                                                       |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `EGN_SUFFIX`, `EGN_VERSION`, `STARTER_ICON_SET`    | `.egn`, the EGN version egon-core writes (`4.0.0`), the icon set a new story starts with (Person and Document)                |
| `newModelText(title)`, `EMPTY_DOCUMENT`            | egon-core's text of a new story (`newStoryDocumentText`), the title folded onto one line: a new file is not dirty once loaded |
| `EXAMPLE_DOCUMENT`, `CinemaTicketExample`          | "Buying a cinema ticket", and `withExampleInserted()` for Insert example                                                      |
| `documentProblems(text)`, `DOCUMENT_PROBLEM_CODES` | Why egon-core's import refuses a text (`checkStoryDocumentText`), at its spot, with a code of the suite (below)               |
| `domainStorytellingNotation` (`./notation`)        | The contract's `NotationDescriptor`: egon-core's `mergeDomainStoryText`, and an outline of the story                          |

Plain TypeScript with no diagram-js, no DOM and of egon-core only `egon-core/document`: Oxlint and
dependency-cruiser keep it so.

## The outline

`domainStorytellingNotation.outline(text)` is what a reader sees in a story, for page exports and
agents: the title, description and scope (`Story`), the actors and work objects by their icon,
with the group each lies in, the activities as sentences in sequence order (`1. Moviegoer asks for
Two seats at Cashier`: a numbered activity, then the activities without a number that carry its
work object on), the groups with their members and the annotations with what they are linked to.
It reads every shape egon.io wrote, also written as JSON text whose content is the document, as
the import does, and leaves out the activities and links the import drops. It numbers the
activities as the import repairs their numbers, so its sentences are those the canvas shows: only
an activity from an actor has a number; a whole number from 1 to 9999 stays, and an activity from
an actor without one takes the lowest number still free. A text the import refuses has an empty
outline. `findings(text)` runs egon-core's check once and reads no outline.

## Finding codes

Each finding of `documentProblems` carries a `code`, `<subject>-<problem>`; hosts switch on it, the
message may be reworded. `DOCUMENT_PROBLEM_CODES` lists all of them. A text egon-core's import
refuses has one error, as the import stops at the first reason: its message is egon-core's, which
names the place, and its code is the suite's, from egon-core's `reason` and, where the reason only
says what kind of value is wrong (`not-a-string`, `not-a-finite-number`, ...), from the field the
refusal's `path` leads to. The finding marks the value the path leads to; a missing field marks the
object that lacks it, an object or list is marked by its key, and a level written as JSON text
inside a string (egon.io 1.x) is marked as that string. The document itself is marked on its first
line, also one written as JSON text, whose content egon-core reads as the document. A text nested
deeper than a tree parser descends has no tree: a value nested too deep is marked at the first
bracket that opens deeper than 1,000 levels, and any other finding on the first line. A text the
import takes may have the one warning, `version-unknown`: egon-core takes any version.

| Code                           | The finding                                                                                                         | egon-core's `reason`                                                              |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| `json-unreadable`              | the text is no JSON, or JSON with comments or trailing commas                                                       | `invalid-json`                                                                    |
| `document-unreadable`          | the JSON, or the JSON of a document written as JSON text, is neither an object nor a list of elements               | `unrecognized-format`                                                             |
| `value-nesting-outside-limits` | an object or list more than 1,000 levels deep, a legacy story counted as deep as its EGN 4.0.0 export puts it       | `nested-too-deep`                                                                 |
| `story-missing`                | an object with neither `domainStory` nor the legacy `dst`                                                           | `unrecognized-format`                                                             |
| `story-unreadable`             | a `domainStory` or `dst` that is neither a story object nor a list of elements, or JSON text of no list of elements | `unrecognized-format`, `invalid-json`                                             |
| `elements-missing`             | a story object without its `businessObjects` list                                                                   | `unrecognized-format`                                                             |
| `version-unreadable`           | a version that is no text                                                                                           | `not-a-string`                                                                    |
| `version-unknown`              | a version newer than the one egon-core writes, or no version number (a warning, the suite's own check)              |                                                                                   |
| `title-unreadable`             | a title that is no text                                                                                             | `not-a-string`                                                                    |
| `description-unreadable`       | a description, or a legacy `info`, that is no text                                                                  | `not-a-string`                                                                    |
| `scope-unreadable`             | a scope that is no object, or one of its fields that is no text                                                     | `not-an-object`, `not-a-string`                                                   |
| `icon-set-unreadable`          | an icon set, its name, its actors or work objects, or the legacy `domain` text, that does not read                  | `not-an-object`, `not-a-string`, `invalid-json`                                   |
| `element-unreadable`           | an element that is no object                                                                                        | `not-an-object`                                                                   |
| `id-missing`                   | an element without an id, or with `null`                                                                            | `not-a-string`                                                                    |
| `id-empty`                     | an element with an empty id                                                                                         | `empty-string`                                                                    |
| `id-unreadable`                | an id that is no text                                                                                               | `not-a-string`                                                                    |
| `id-duplicate`                 | an id used twice                                                                                                    | `duplicate-element-id`                                                            |
| `id-reserved`                  | an id the canvas keeps for itself (`__implicitroot…`) or one every JavaScript object has (`constructor`)            | `reserved-element-id`                                                             |
| `type-missing`                 | an element without a type, or with `null`                                                                           | `not-a-string`                                                                    |
| `type-empty`                   | an element with an empty type                                                                                       | `empty-string`                                                                    |
| `type-unknown`                 | a type that is no element of a domain story, or no text                                                             | `unsupported-element-type`, `not-a-string`                                        |
| `property-unreadable`          | an element field of the wrong kind: `name`, `text`, `pickedColor`, `parent`, `children`, `number`, …                | `not-a-string`, `not-a-boolean`, `not-a-finite-number`, `not-an-array-of-strings` |
| `position-unreadable`          | a shape whose `x` or `y` is no finite number                                                                        | `not-a-finite-number`                                                             |
| `position-outside-limits`      | a shape whose `x` or `y` lies past a 32-bit float (about ±3.4e38), which the canvas cannot place                    | `position-out-of-range`                                                           |
| `size-unreadable`              | a `width` or `height` that is no number above 0, an annotation's legacy height included                             | `not-a-finite-number`, `not-positive`                                             |
| `source-missing`               | an activity or connection without a source, or with `null`                                                          | `not-a-string`                                                                    |
| `source-empty`                 | an activity or connection with an empty source                                                                      | `empty-string`                                                                    |
| `source-unreadable`            | a source that is no text                                                                                            | `not-a-string`                                                                    |
| `target-missing`               | an activity or connection without a target, or with `null`                                                          | `not-a-string`                                                                    |
| `target-empty`                 | an activity or connection with an empty target                                                                      | `empty-string`                                                                    |
| `target-unreadable`            | a target that is no text                                                                                            | `not-a-string`                                                                    |
| `waypoints-unreadable`         | an activity or connection between two shapes with fewer than two waypoints, or one that is no point                 | `too-few-waypoints`, `not-a-finite-number`, …                                     |
| `group-nesting-outside-limits` | a group nested more than 1,000 deep, by egon-core's own nesting rules                                               | `groups-nested-too-deep`                                                          |

A reason a later egon-core adds is mapped by the field its path leads to, `document-unreadable` at
the last. `problems.sync.browser.test.ts` in the renderer holds these findings to egon-core's
import: a text it refuses has its refusal, with a code of its reason, and a text it takes has no
error.

Architecture and tests: [`AGENTS.md`](../../AGENTS.md).

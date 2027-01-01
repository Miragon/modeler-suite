# @miragon/team-topologies-operations

[![npm](https://img.shields.io/npm/v/@miragon/team-topologies-operations)](https://www.npmjs.com/package/@miragon/team-topologies-operations)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](https://github.com/Miragon/modeler-suite/blob/main/modelers/team-topologies/LICENSE)

Edit a `.tt` file with operations, and read what it holds, without a canvas. A [Team Topologies diagram](https://miragon.github.io/modeler-suite/modelers/team-topologies) shows an organisation's teams by their type, how each pair of them interacts, and the flow of change. This package is for a host that changes such diagrams from code, such as an MCP server: the host takes the diagram's text and a list of operations, and gets the new text and a report back.

## What you get

- **An engine:** `teamTopologyEngine.apply(text, operations, context)` adds, changes, retypes, moves, connects and removes teams, interactions, flows of change and annotations, places what is new, and answers the file's canonical text with a report. No operation takes a coordinate: a team goes `below`, `above`, `leftOf` or `rightOf` another, and an interaction `between` two teams or from its `provider` to its `consumer`. A moved team takes its interactions along, and no operation changes which teams another interaction connects. A new flow of change goes over all teams, and an arrow that reached over them all grows with them. The format keeps two decimals: a file with more is rounded on its first write, as the modeler's own save rounds it, and read as it is rounded. Its `catalog` describes every operation, with a [zod](https://zod.dev/) schema for each.
- **Three layout modes:** `teamTopologyEngine.layout(text, "tidy", context)` moves teams that overlap apart, `"redraw"` lays the whole diagram out anew, `"repair"` moves no team and puts each interaction back on the edges of its two teams. A diagram with a team drawn around others can be edited and repaired, but `"tidy"` and `"redraw"` refuse it.
  - **Columns or lanes:** the stream-aligned teams stay what they are drawn as, side by side or stacked, lanes dragged out of line and a single wide one included. A batch goes on with what it found, whatever it removes or adds. A diagram without stream-aligned teams gets lanes, on the grid of the drawing guide, or columns where the batch puts its teams beside each other or asks for what lanes cannot say, such as two teams that work with a platform which serves a third; the report says why then.
  - **A batch on lanes** keeps what the drawing says, moves no more than it has to, and names what it moved:
    - **Lanes:** a new lane joins the stack over the platform, next to the lanes it works with, and what is below goes down; the gap of a removed one closes. Lanes that a `connect` has work together or share a team come next to each other. A lane that becomes another type of team leaves the stack with its interactions, at the size of its new type, and the others keep their platform; a team at their side, or a platform that serves nobody, joins them when it becomes one. Where that cannot be drawn, as where one of its interactions would have no place or a team is drawn in it, it stays: a note says so, and another one which lanes the platform no longer serves. A team at their side that works with others there alone comes to the lane that it is to work with. New lanes with a platform of their own, and one that a hint puts below a flow of change or another platform, start a stack under the others.
    - **Services:** a platform serves every lane of the stack over it through one triangle on the lowest, so a `connect` to another lane reorders the stack and names that triangle. A lane that no longer uses the platform goes above the others, 90 off. Adding and connecting ends no service, and the report says for each platform which lanes it serves now or no longer, and which of the new ones it leaves out.
    - **Beside the lanes:** a team is as high as the lanes it works with, and gets its own height back when it works with none. Where another one needs its place, it goes lower or to the other side. A subsystem that serves a lane stands under the lane's right end.
    - **Groupings:** a team drawn around lanes, as around an area or all that a platform serves, is no lane itself. It goes and grows with the lanes in it, and a line names those that come into it or leave it. All lanes of one that move together take it along, and one that its last lane leaves stays where it is.
    - **Notes:** the note of a business area, as high as its lanes, goes and grows with them. One that would come to lie on something goes off it.
    - **At the platforms:** a lane that works with a platform which serves others goes below it. A further platform, for some of the lanes alone, stands right of the first, under the ends of its lanes, which reach over it. A subsystem that a platform serves stands right of the lowest lane, over the platform's end. A team that works with nobody makes room.
    - **What no drawing of lanes can say** is refused with what is in the way, such as two platforms that share a part of their lanes.
  - **Redraw in lanes:** the lanes get one left edge, one width and the gaps of the drawing guide, the lanes a platform serves together at the bottom, 90 below the others. The only platform is as wide as they are, a team beside them as high as the lanes it works with, and a team that serves one lane from below stands under the end of that lane. A note goes with the team it is on, or else with the lane it stood level with. One right of the teams and as high as the lanes of a business area, from the top of the first to the bottom of the last, stays as high as those, and right of all teams. What a batch draws at the platforms stays there, a further platform under the ends of its own lanes, a lane below the platform that it works with, a subsystem over the end of the one it runs on, and where redraw finds no place for one of them, it refuses. Lanes in several stacks, each over a platform of its own, are refused: redraw draws one stack.
  - **Who is served:** in lanes, redraw refuses where a platform would serve other lanes than before, and tidy where it would no longer serve one. Columns are a stack too where one stands over another: a batch or tidy may put a team there or take it away, a redraw takes it away, and a note in the report says whom the platform serves now or no longer.
- **A reading:** `new TeamTopologySource(text).graph()` gives the diagram as a graph, `new TeamTopologyView(graph).derived()` its counts and a summary, `new TeamTopologyOutline(graph).model()` its outline, and `new TeamTopologyFindings(text).all()` what is wrong with it.

The file names no teams for an interaction: which two it connects follows from where it lies. The schema model holds that rule ([`./interactions`](https://github.com/Miragon/modeler-suite/blob/main/modelers/team-topologies/packages/schema-model/README.md#the-teams-an-interaction-connects)), and the engine and the reading both take it from there.

A platform under stream-aligned teams drawn as lanes serves every lane of the stack through the one interaction with the lowest. The graph and the derived view name the others in that interaction's `alsoServes`, next to `between` and `provider`, and the outline says it on the interaction, on the platform and on each lane.

The engine and its reports stand on [`@miragon/modeler-operations`](https://www.npmjs.com/package/@miragon/modeler-operations), the kit every operations package of the suite builds on, and on [`@miragon/team-topologies-schema-model`](https://www.npmjs.com/package/@miragon/team-topologies-schema-model), which the Team Topologies Modeler reads and writes its files with. Both come along as dependencies.

## Install

```bash
npm install @miragon/team-topologies-operations @miragon/team-topologies-schema-model @miragon/modeler-operations zod
```

`zod` is a peer dependency, so that your schemas and the engine's are one zod's. The schema model and the kit come along with the package; name them too when you import from them, as the example below does.

## Get started

```ts
import { type EngineContext, isEngineRefusal } from "@miragon/modeler-operations";
import {
  teamTopologyEngine,
  TeamTopologyFindings,
  TeamTopologyOutline,
  TeamTopologySource,
} from "@miragon/team-topologies-operations";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

const context: EngineContext = {
  path: "teams/shop.tt",
  // what your tools are called: the engine names them where it tells a caller what to do next
  words: {
    outline: "get_outline",
    edit: "edit_model",
    operations: "describe_operations",
    layout: "layout_model",
    validate: "validate",
  },
};

try {
  const { text, report } = await teamTopologyEngine.apply(
    teamTopologiesNotation.newModelText("Shop"),
    [
      { op: "add", kind: "stream-aligned", name: "Checkout", as: "$checkout" },
      { op: "add", kind: "platform", name: "Cloud", as: "$cloud" },
      { op: "connect", mode: "x-as-a-service", provider: "$cloud", consumer: "$checkout" },
    ],
    context,
  );
  report.created; // ['stream-aligned team team_checkout "Checkout"', …]

  const outline = new TeamTopologyOutline(new TeamTopologySource(text).graph()).model();
  outline.counts; // { teams: 2, interactions: 1, flows: 0, annotations: 0 }
  new TeamTopologyFindings(text).all(); // []
} catch (error) {
  // an operation the engine does not carry out: a code, and a message for whoever sent it
  if (!isEngineRefusal(error)) throw error;
  console.error(error.code, error.message);
}
```

The engine applies all operations or none. It reads and writes no file: you save `text`.

## Entries

- **`.`** holds the engine and the whole reading.
- **`./reading`** holds `TeamTopologySource`, `TeamTopologyView` and `TeamTopologyOutline`.
- **`./findings`** holds `TeamTopologyFindings` and its codes, for a validator.

`./reading` loads the kit and the schema model's `./interactions`, neither zod nor nanoid. `./findings` loads the whole schema model with both, and neither entry loads the engine. All three run in Node, in a worker and in the browser: they import no Node builtin and no DOM library.

The package is published as ES modules only, as the kit is. A CommonJS caller loads it with `import()`, or with `require()` on Node 22.12 and later.

## Finding codes

Each finding has a `severity`, a `code` and a `message`. Switch on the code; the message is for people and may be reworded.

| Code                           | Severity | The finding                                                                                                               |
| ------------------------------ | -------- | ------------------------------------------------------------------------------------------------------------------------- |
| `document-unreadable`          | ERROR    | the schema model refuses the text, one finding per error                                                                  |
| `interaction-misplaced`        | WARN     | an interaction lies in the gap between two teams instead of over their edges; it is read as if it lay there               |
| `interaction-teams-unreadable` | WARN     | an interaction's place names no two teams, so what it connects is unknown                                                 |
| `interaction-duplicate`        | WARN     | a second interaction on two teams that are connected already                                                              |
| `provider-misplaced`           | WARN     | a platform lies above the team it shares an x-as-a-service with; the lower team provides, so the platform reads as served |

## Moved as measured

The files under `src/engine` and `src/reading`, and the tests with their fixtures, are copied from designIQ (Miragon/design-iq) at commit `b7da05eb`, without its history: `src/engine` from `packages/model-engines/src/team-topology`, `src/reading` from `packages/notations/reading/team-topology`, and the tests from the `test` folders of the two packages. Their comments still cite designIQ's paths and notes. Written here are the entries `src/index.ts`, `src/reading.ts` and `src/findings.ts`, `test/engine.conformance.test.ts` and the `test/*.sync.test.ts`.

Until designIQ has replaced its own engine with this one, a line of a moved file changes only for one of the reasons of [the rule of the board's port](https://github.com/Miragon/modeler-suite/blob/main/modelers/board/AGENTS.md#the-rule-of-this-port-moved-as-measured): here the new layout with its `.js` specifiers, the schema model's `./interactions` in the place of designIQ's own copy of that rule and a test's name, which is that of the file it tests (reason 1; in five files a comment that spoke of designIQ's copy says so too), and the suite's tooling, which formats with Prettier and runs the tests in Vitest (reason 7). Any other change is a fix the owner decides on, with a test that fails without it (reason 5).

`test/engine.conformance.test.ts` runs the kit's engine checks (`@miragon/modeler-operations/conformance`) on this engine.

## Help and feedback

- **Documentation:** the [Team Topologies modeler](https://miragon.github.io/modeler-suite/modelers/team-topologies), and [the file format](https://miragon.github.io/modeler-suite/modelers/team-topologies/format).
- **Bugs and ideas:** [open an issue](https://github.com/Miragon/modeler-suite/issues).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[MIT](https://github.com/Miragon/modeler-suite/blob/main/modelers/team-topologies/LICENSE) © Miragon GmbH

# Miragon modeler suite

[![CI](https://github.com/Miragon/modeler-suite/actions/workflows/ci.yml/badge.svg)](https://github.com/Miragon/modeler-suite/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/github/license/Miragon/modeler-suite)](LICENSE)

**Strategy and architecture diagrams as plain text, right next to your code.**

Seven modelers for the notations teams use to think about their business and their systems:
Wardley Maps, Event Storming, Team Topologies, Context Maps, Value Chain, the C4 model and the
Business Model Canvas. Each
one runs in the browser, in VS Code and in [Orca](https://orca.dev).

[Documentation](https://miragon.github.io/modeler-suite/) ·
[Extension pack](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.miragon-modeler-collection) ·
[Orca plugins](https://github.com/Miragon/orca-plugins) ·
[Issues](https://github.com/Miragon/modeler-suite/issues)

![The web apps of Wardley Maps, Event Storming, Team Topologies, Context Maps and Value Chain open their built-in examples one after another](docs/assets/demo.gif)

## Why we built this

A Wardley Map on a whiteboard photo or a team topology in a slide deck goes stale the day after the
workshop. Nobody can review it, nobody can see what changed, and nobody finds it again.

So every modeler stores its diagram as a small text file. It lives in your repository, shows up as
a readable diff in a pull request and evolves with the code it describes. You edit it on a canvas,
in a text editor, or let your AI assistant write it.

## The modelers

| Modeler                                                           | Files                                                 | Web app                                                                                      | VS Code extension                                                                                                                                                                         |
| ----------------------------------------------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Wardley Maps](modelers/wardley-maps/README.md)                   | `.wmap`, `.owm` (OWM text DSL)                        | [wardley-maps.modeler.miragon.io](https://wardley-maps.modeler.miragon.io)                   | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.wardley-mapping-modeler) · [Open VSX](https://open-vsx.org/extension/miragon-gmbh/wardley-mapping-modeler) |
| [Event Storming](modelers/event-storming/README.md)               | `.storm` (line DSL)                                   | [event-storming.modeler.miragon.io](https://event-storming.modeler.miragon.io)               | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.event-storming-modeler) · [Open VSX](https://open-vsx.org/extension/miragon-gmbh/event-storming-modeler)   |
| [Team Topologies](modelers/team-topologies/README.md)             | `.tt`, `.ttm.json`, editable `*.tt.png`               | [team-topologies.modeler.miragon.io](https://team-topologies.modeler.miragon.io)             | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.team-topologies-modeler) · [Open VSX](https://open-vsx.org/extension/miragon-gmbh/team-topologies-modeler) |
| [Context Maps](modelers/context-maps/README.md)                   | `.cm`, `.cm.json`, editable `*.cm.png`; `.cml` in/out | [context-maps.modeler.miragon.io](https://context-maps.modeler.miragon.io)                   | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.context-maps-modeler) · [Open VSX](https://open-vsx.org/extension/miragon-gmbh/context-maps-modeler)       |
| [Value Chain](modelers/value-chain/README.md)                     | `.vc`, `.vc.json`                                     | no public deployment yet                                                                     | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.value-chain-modeler)                                                                                       |
| [C4 model](modelers/c4/README.md)                                 | `.c4`, `.dsl` (Structurizr DSL)                       | [c4.modeler.miragon.io](https://c4.modeler.miragon.io)                                       | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.c4-modeler) · [Open VSX](https://open-vsx.org/extension/miragon-gmbh/c4-modeler)                           |
| [Business Model Canvas](modelers/business-model-canvas/README.md) | `.bmc` (YAML: the nine blocks and their stickies)     | [business-model-canvas.modeler.miragon.io](https://business-model-canvas.modeler.miragon.io) | [Marketplace](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.business-model-canvas-modeler)                                                                             |

Every modeler above except C4 is also an [Orca](https://orca.dev) plugin (Orca 1.4.252 or
later): search for **Miragon** in Settings → Plugins, or see
[Miragon/orca-plugins](https://github.com/Miragon/orca-plugins#install). Each modeler's README
covers its features, its file format and its npm packages.

### Try it in 30 seconds

> Open one of the web apps above and start from its built-in example. Or install the
> [Miragon Modeler Collection](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.miragon-modeler-collection)
> in VS Code and open any of the files above: the modeler opens as a custom editor.

### A preview: the board

[The board](modelers/board/README.md) is an eighth modeler: a canvas of a repository's own files
(`.board`), on which the models above are shown and edited in place, each saved in its own file,
next to notes, images, groups and arrows. Its VS Code extension, **Modeler Board**
(`miragon-gmbh.board-modeler`), is a preview that the board's releases publish. It is not in the
extension pack yet, there is no public web app, and it has no Orca plugin.

### In progress: Domain Storytelling

[Domain Storytelling](modelers/domain-storytelling/README.md) draws domain stories (`.egn`, the
JSON format of [egon.io](https://egon.io/)): actors and work objects, connected by numbered
activities. It draws with [egon-core](https://github.com/Miragon/egon-core), the core of egon.io,
in a web app and a VS Code extension. It is in progress and not published yet: no web app, no
extension on a marketplace, no Orca plugin. Once it is published, the extension replaces Miragon's
[Egon.io extension](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.egon-vscode-extension).

## With your AI assistant

The Claude Code plugins teach Claude the methods and the file formats, so it can draft a map from
a strategic question or review a board with feedback notes in the file:

```text
/plugin marketplace add Miragon/modeler-suite
/plugin install wardley-maps-modeler@modeler-suite
/plugin install event-storming-modeler@modeler-suite
/plugin install team-topologies-modeler@modeler-suite
/plugin install business-model-canvas-modeler@modeler-suite
```

## Contributing

Found a bug or have an idea? Please [open an issue](https://github.com/Miragon/modeler-suite/issues/new).
We currently don't accept pull requests from outside the team. To run a modeler locally:

```sh
npm ci
npm run build:shared
npm run wardley-maps dev:webapp:plain  # http://127.0.0.1:5180
```

The repository layout, setup, tests and conventions are in [CONTRIBUTING.md](CONTRIBUTING.md).
Want to build a modeler for another notation? The `modeler-kit` plugin starts one from a runnable
template.

## Sponsor

We keep Miragon modeler suite open source and maintain it between client projects. If your strategy and architecture diagrams live next to your code with it, we'd appreciate it if you give it a star on GitHub or [sponsor it](https://github.com/sponsors/Miragon).

## Support

Questions, ideas or commercial support? Write to [info@miragon.io](mailto:info@miragon.io) or open
an [issue](https://github.com/Miragon/modeler-suite/issues).

## Attributions

The notations belong to the people who created them. The modelers are independent tools that
implement them, not affiliated with or endorsed by their authors.

- **Wardley Maps** by Simon Wardley, described in his book [_Wardley Maps_](https://medium.com/wardleymaps)
  (CC BY-SA 4.0). The file format is the one of [Online Wardley Maps](https://onlinewardleymaps.com/).
- **Event Storming** by Alberto Brandolini, [_Introducing EventStorming_](https://leanpub.com/introducing_eventstorming).
- **Team Topologies** by Matthew Skelton and Manuel Pais, [_Team Topologies_](https://teamtopologies.com/book).
- **Context Maps** after strategic Domain-Driven Design; `.cml` files and most of the rules come
  from [Context Mapper](https://contextmapper.org/).
- **Value Chain** by Michael Porter, _Competitive Advantage_ (1985).
- **C4 model** by Simon Brown, [c4model.com](https://c4model.com). The C4 Modeler is compatible with
  Structurizr DSL: it opens a Structurizr `workspace.dsl` as it is and keeps it a file Structurizr
  opens. Structurizr is a product of Structurizr Limited; this project is not affiliated with or
  endorsed by Structurizr Limited.
- **Business Model Canvas** by Strategyzer AG (strategyzer.com), licensed under
  [CC BY-SA 3.0](https://creativecommons.org/licenses/by-sa/3.0/); every canvas and every export of
  the modeler carries that attribution. The hints are Miragon's own. This project is not affiliated
  with or endorsed by Strategyzer AG.
- **Domain Storytelling** by Stefan Hofer and Henning Schwentner,
  [domainstorytelling.org](https://domainstorytelling.org/). The modeler draws with egon-core, the
  core of [egon.io](https://github.com/WPS/egon.io) by WPS - Workplace Solutions, and reads and
  writes its `.egn` files.

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture. The canvases build on [diagram-js](https://github.com/bpmn-io/diagram-js) by [bpmn.io](https://bpmn.io/), the board on [React Flow](https://github.com/xyflow/xyflow) by [xyflow](https://xyflow.com/), Domain Storytelling on [egon-core](https://github.com/Miragon/egon-core), the core of [egon.io](https://github.com/WPS/egon.io).

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

Distributed under the [MIT License](LICENSE), except
[`modelers/domain-storytelling`](modelers/domain-storytelling), which is
[GPL-3.0-or-later](modelers/domain-storytelling/LICENSE) because it bundles egon-core
(GPL-3.0-or-later).

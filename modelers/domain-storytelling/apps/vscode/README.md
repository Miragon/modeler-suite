# Domain Storytelling for VS Code

[![License: GPL-3.0-or-later](https://img.shields.io/badge/license-GPL--3.0--or--later-blue)](https://github.com/Miragon/modeler-suite/blob/main/modelers/domain-storytelling/LICENSE)

**In progress, not published yet.**

Tell how people and systems work together in your domain, and draw it in VS Code: domain stories
in the style of [Domain Storytelling](https://domainstorytelling.org/), with actors and work
objects connected by numbered activities. Each story is a plain `.egn` file, the format of
[egon.io](https://egon.io/), so it stays in your own repository, next to your code, and opens in
egon.io as well.

Free and open source (GPL-3.0-or-later). No account, no telemetry, and it works offline.

## Get started

1. Run **Domain Storytelling: New Domain Story from Example** from the Command Palette
   (`Ctrl/Cmd+Shift+P`), or open any `.egn` file with **Open With… › Domain Story**.
2. New to Domain Storytelling? A domain story is read sentence by sentence: an actor does
   something with a work object, and the activity's number tells the order. The walkthrough
   **Get Started with Domain Storytelling** shows you how to read and edit one.

The editor opens `.egn` files as an option, so it never replaces another editor you set up for
them, such as the Egon.io extension. To make it the default, choose **Configure default editor for
'\*.egn'…** in **Open With…**.

## Draw on the canvas

Place actors and work objects from the palette. Select one to append the next element from its
context pad or to connect it to another: the connection becomes a numbered activity with its own
label. Group what belongs together, add notes, and rename anything with a double-click. Undo and
save work as for any other file.

## Export for slides

Export a story as PNG or SVG from the menu. The `.egn` file stays the source you edit.

## Text and story side by side

**Domain Storytelling: Open Source to the Side** shows the story's JSON next to the canvas. Type in
the JSON and the canvas follows. Edit the canvas and the JSON changes.

## Mistakes show up as problems

The **Problems** view points at what is wrong in the file. While the JSON can't be read as a story,
the canvas shows the last valid version read-only, and the text stays as you wrote it.

## egon.io compatible

The editor draws with egon-core, the core of egon.io. It reads the EGN files egon.io writes and
writes EGN 4.0.0, so you can switch between both tools. It opens `.egn` files only: an older
egon.io story in a `.dst` file opens once you rename it to `.egn`, and is saved as EGN.

## Good to know

- Needs VS Code 1.96 or later on the desktop. VS Code for the Web is not supported.
- There is no live co-editing. Share stories through Git.
- **Keyboard shortcuts…** in the story's menu lists every key and gesture.
- The story stays light in dark themes.

## Links

[Report an issue](https://github.com/Miragon/modeler-suite/issues)
·
[Source and contributing](https://github.com/Miragon/modeler-suite/blob/main/modelers/domain-storytelling/CONTRIBUTING.md)
·
[Third-party licences](https://github.com/Miragon/modeler-suite/blob/main/modelers/domain-storytelling/apps/vscode/THIRD_PARTY_NOTICES.md)

## Sponsor

We keep Domain Storytelling for VS Code open source and maintain it between client projects. If you tell your domain's stories with it, we'd appreciate it if you give it a star on GitHub or [sponsor it](https://github.com/sponsors/Miragon).

## Credits

Built and maintained by [Miragon](https://miragon.io/), a consultancy for process automation and software architecture. It draws with [egon-core](https://github.com/Miragon/egon-core), Miragon's standalone core of [egon.io](https://github.com/WPS/egon.io) by [WPS](https://www.wps.de/), on [diagram-js](https://github.com/bpmn-io/diagram-js) by [bpmn.io](https://bpmn.io/). Domain Storytelling is the method of Stefan Hofer and Henning Schwentner.

Looking for more? See [our other tools](https://miragon.io/tools/).

## License

[GPL-3.0-or-later](https://github.com/Miragon/modeler-suite/blob/main/modelers/domain-storytelling/LICENSE)

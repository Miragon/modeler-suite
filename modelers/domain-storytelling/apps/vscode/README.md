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
   (`Ctrl/Cmd+Shift+P`), or open any `.egn` file.
2. New to Domain Storytelling? A domain story is read sentence by sentence: an actor does
   something with a work object, and the activity's number tells the order. The walkthrough
   **Get Started with Domain Storytelling** shows you how to read and edit one.

## Coming from the Egon.io extension

This extension replaces Miragon's extension **Egon.io** (`miragon-gmbh.egon-vscode-extension`).
Uninstall the old one: your `.egn` files then open here, with the icons they already use. The first
change on the canvas saves an older story as EGN 4.0.0.

While both are installed, each is a default editor for `.egn`. VS Code opens the file in one of the
two, asks once with **There are multiple default editors available for the resource**, and keeps
that one unless you choose **Configure Default**. If you ever set the old editor as your default,
remove the line `"*.egn": "egon.io"` from the setting `workbench.editorAssociations`: without the
old extension, newer versions of VS Code open the file as text because of it.

Two things of the old extension are not here. It added your own SVG files from `.egon/icons` to the
palette of every story: here you add them to a story with [**Icons…**](#choose-the-icons). And it
showed a minimap.

## Draw on the canvas

Place actors and work objects from the palette. Select one to append the next element from its
context pad or to connect it to another: the connection becomes a numbered activity with its own
label. Group what belongs together, add notes, and rename anything with a double-click. The arrow
keys move what is selected, with Shift in larger steps; an activity follows the elements it connects.
Undo and save work as for any other file.

## Choose the icons

A new story starts with nine icons, those of egon.io. **Icons…** in the story's menu changes what
the palette offers: search about 100 icons for actors and work objects, put them in the order you
like, or add an SVG file of your own with a name. The canvas fills an icon with one colour, so choose
one made of filled shapes, not of lines.

Apply writes the icons into the story's file, so everybody who opens it has them.
**Undo** in VS Code takes the change back. Only an element whose icon was missing from the file keeps
the one you gave it. An icon you remove stays on the canvas where the story
uses it, and is back in the palette when you open the file again.

## Say what the story is about

**Story properties…** in the story's menu holds its title, a description and its scope: the
granularity, the point in time (as is or to be) and the domain purity (pure or digitalized). Fill in
what helps your readers and leave the rest on **None**. Apply is one change you can undo.

## Tell it sentence by sentence

**Replay story** in the story's menu shows the first sentence and hides the rest. Go on with the bar
on the canvas or with the arrow keys: each sentence joins what was told before, the current one
bold. The bar can show the groups too. Escape brings the whole story back. A replay changes nothing
in the file, and works on a read-only story too. It ends when the story changes.

## Export for slides

Export a story as PNG or SVG from the menu. The `.egn` file stays the source you edit.

## Text and story side by side

**Domain Storytelling: Open Source to the Side** shows the story's JSON next to the canvas. Type in
the JSON and the canvas follows. Edit the canvas and the JSON changes.

## Mistakes show up as problems

The **Problems** view points at what is wrong in the file. While the JSON can't be read as a story,
the canvas shows the last valid version read-only, and the text stays as you wrote it.

A warning names something the canvas can't show, such as an activity whose actor is missing from the
file. The file keeps it until your first change on the canvas, which removes it. Fix it in the text
before you draw, or undo to get it back.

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

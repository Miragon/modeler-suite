# Domain Storytelling Modeler

**In progress, not published yet.** Draw domain stories in the browser and in VS Code: actors and
work objects, connected by numbered activities that tell how work flows through a domain. A story
is saved as an `.egn` file, the JSON format of [egon.io](https://egon.io/), so egon.io opens it
too.

The modeler draws with [egon-core](https://github.com/Miragon/egon-core), the core of egon.io, and
puts the chrome of the Miragon modeler suite around it: the same menus, shortcuts, exports and
start screen as the suite's other modelers.

## Use it where you work

- **Web app:** `apps/webapp`, not deployed yet. Run it with `npm run domain-storytelling dev:webapp`
  (`http://localhost:5185`).
- **VS Code:** `apps/vscode`, the extension **Domain Storytelling Modeler**
  (`miragon-gmbh.domain-storytelling-modeler`), not on a marketplace yet. It opens `*.egn` files by
  default and replaces Miragon's
  [Egon.io extension](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.egon-vscode-extension):
  [Coming from the Egon.io extension](apps/vscode/README.md#coming-from-the-egonio-extension) says
  what to do with the old one.

## The `.egn` file

EGN 4.0.0: one JSON object with the story's title, description and scope, its domain elements and
activities, and the icon set it draws with. A new story has egon.io's nine icons; **Icons…** in the
menu offers about 100 more in the browser and in VS Code, and takes your own SVG files. egon-core also reads the older DST JSON of egon.io.

## Licence

GPL-3.0-or-later, see [LICENSE](LICENSE): unlike the rest of the suite (MIT), this folder bundles
egon-core, which is GPL-3.0-or-later. Domain Storytelling is the method of Stefan Hofer and Henning
Schwentner ([domainstorytelling.org](https://domainstorytelling.org/)); egon.io is by WPS -
Workplace Solutions. The icons for actors and work objects are Google's Material Icons (Apache-2.0).

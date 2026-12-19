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
  (`miragon-gmbh.domain-storytelling-modeler`), not on a marketplace yet. It opens `*.egn` files
  as an option beside the existing [Egon.io extension](https://marketplace.visualstudio.com/items?itemName=miragon-gmbh.egon-vscode-extension),
  never in its place.

## The `.egn` file

EGN 4.0.0: one JSON object with the story's title and description, its domain elements and
activities, and the icon set it draws with. egon-core also reads the older DST JSON of egon.io.

## Licence

GPL-3.0-or-later, see [LICENSE](LICENSE): unlike the rest of the suite (MIT), this folder bundles
egon-core, which is GPL-3.0-or-later. Domain Storytelling is the method of Stefan Hofer and Henning
Schwentner ([domainstorytelling.org](https://domainstorytelling.org/)); egon.io is by WPS -
Workplace Solutions.

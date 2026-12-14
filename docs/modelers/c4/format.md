---
description: "Structurizr DSL in the C4 modeler's .c4 and .dsl files: which elements, relationships, views and styles it draws and edits, what it keeps as written, and where it stores the layout."
---

# Structurizr DSL in the C4 modeler

A C4 model is a plain text file in [Structurizr DSL](https://docs.structurizr.com/dsl), saved as `.c4` or `.dsl`: a `.c4` file and a `workspace.dsl` with the same bytes are the same workspace. The [C4 modeler](/modelers/c4) draws and edits it on a canvas and leaves every byte it does not change as you wrote it, so the Structurizr CLI, Structurizr local and the Structurizr server still open the file.

Compatible with Structurizr DSL. Structurizr is a product of Structurizr Limited; this project is not affiliated with or endorsed by Structurizr Limited.

## A complete workspace

```structurizr
workspace "Coffee Subscription" "A monthly box of coffee and the systems behind it." {

    model {
        subscriber = person "Subscriber" "Orders a monthly box of coffee."
        shop = softwareSystem "Coffee Shop" "Sells coffee subscriptions online." {
            webApp = container "Web App" "Takes subscriptions in the browser." "TypeScript, React"
            api = container "API" "Manages subscriptions and orders." "Kotlin, Spring Boot" {
                billing = component "Billing" "Charges the monthly fee." "Spring bean"
            }
            database = container "Database" "Stores subscriptions." "PostgreSQL" "Database"
        }
        payments = softwareSystem "Payment Provider" "Takes card payments." "Existing System"

        subscriber -> webApp "Subscribes with" "HTTPS"
        webApp -> api "Makes API calls to" "JSON/HTTPS"
        api -> database "Reads from and writes to" "SQL"
        billing -> payments "Charges cards with" "HTTPS"
    }

    views {
        systemContext shop "SystemContext-shop" "Who uses the shop and what it depends on." {
            include *
            autoLayout tb 300 160
        }
        container shop "Containers-shop" "The parts the shop is built from." {
            include *
            autoLayout tb 300 160
            properties {
                "c4modeler.element.api" "560,640"
                "c4modeler.element.database" "560,920"
                "c4modeler.element.payments" "0,640"
                "c4modeler.element.subscriber" "572,0"
                "c4modeler.element.webApp" "560,360"
            }
        }

        styles {
            element "Person" {
                shape person
                background "#08427B"
                color "#FFFFFF"
                stroke "#052E57"
            }
            element "Software System" {
                background "#1168BD"
                color "#FFFFFF"
                stroke "#0B4F91"
            }
            element "Container" {
                background "#2D72B8"
                color "#FFFFFF"
                stroke "#1F5A96"
            }
            element "Component" {
                background "#85BBF0"
                color "#1D1D1D"
                stroke "#4F86C0"
            }
            element "Existing System" {
                background "#6B6B6B"
                color "#FFFFFF"
                stroke "#4D4D4D"
            }
            element "Database" {
                shape cylinder
            }
        }
    }
}
```

A file holds exactly one `workspace` block, with at most one `model` block for the elements and relationships and one `views` block for the views and styles. The system context view is laid out automatically, the container view from [the positions in its `properties` block](#where-the-modeler-keeps-the-layout).

## How a statement is written

- One statement per line: a keyword and its values, separated by spaces, a value with spaces in double quotes. Keywords and identifiers ignore case.
- Values are positional: `""` skips one, so `container "Database" "" "" "Database"` sets only the name and the tags.
- A block opens with `{` at the end of a line and closes with `}` on a line of its own.
- `\n` in a quoted value is a line break, and `"""` lines enclose a text block.
- `//`, `#` and `/* … */` comments stand on lines of their own.

## Elements

| Statement                                            | Where                                       |
| ---------------------------------------------------- | ------------------------------------------- |
| `person <name> [description] [tags]`                 | the model or a group                        |
| `softwareSystem <name> [description] [tags]`         | the model or a group                        |
| `container <name> [description] [technology] [tags]` | a software system or a group                |
| `component <name> [description] [technology] [tags]` | a container or a group                      |
| `element <name> [metadata] [description] [tags]`     | the model or a group: a custom element      |
| `group <name> { … }`                                 | the model, a software system or a container |

Write `<identifier> =` before an element to refer to it: `api = container "API"`. Identifiers hold letters, digits, `_` and `-`, and do not start with `-`. An element's block may also set `description`, `technology` (containers and components), `tag` or `tags`, `url`, `properties { … }` and `perspectives { … }`; the last statement wins.

Every element carries the tag `Element` and the tag of its kind: `Person`, `Software System`, `Container` or `Component`. The modeler tags a database container `Database`, and offers `Existing System` as **External** when the styles use it. Names are unique per kind and parent.

## Relationships

| Statement                                                     | Where                                        |
| ------------------------------------------------------------- | -------------------------------------------- |
| `<source> -> <destination> [description] [technology] [tags]` | the model, or an element's block             |
| `-> <destination> …` or `this -> <destination> …`             | an element's block: from the block's element |

A relationship carries the tag `Relationship`; its block takes the same fields as a container's. Write `<identifier> =` before it to name it, and the modeler stores its bends under that name. Define both ends above it, and never relate an element to the element it is inside.

**Implied relationships.** A relationship from a component also connects its container and software system, unless a relationship already connects them: `billing -> payments` shows as `api -> payments` in the container view. `!impliedRelationships false` turns them off. They are drawn, not edited: edit the relationship they come from.

## Identifiers

Identifiers are unique in the whole workspace, unless `!identifiers hierarchical` prefixes a container's or component's identifier with its parents': `shop.api`. An element without one gets one from its name (`"Payment API"` becomes `paymentApi`), written into the file when an edit first needs it. `!element <identifier> { … }` and `!relationship <identifier> { … }` open one again further down.

## Views

The modeler draws and edits `systemLandscape [key] [description] { … }` and the `systemContext`, `container` and `component` views, which name their software system or container before the key; it [keeps the others as written](#what-the-modeler-keeps-as-written). A view's block may hold:

| Statement                                                     | Means                                           |
| ------------------------------------------------------------- | ----------------------------------------------- |
| `include <term> …`, `exclude <term> …`                        | what the view shows, in the order written       |
| `autoLayout [tb\|bt\|lr\|rl] [rank] [node] [edge] [vertices]` | automatic layout; without values `lr 100 50 50` |
| `title <title>`, `description <description>`                  | drawn above the view                            |
| `default`                                                     | the view that opens first                       |
| `properties { … }`                                            | the modeler's layout, beside your own           |
| `animation { … }`, `animationStep …`                          | kept as written                                 |

`include` and `exclude` take `*`, `*?`, identifiers, relationship terms such as `a -> b`, and most `element.` and `relationship.` expressions joined with `&&` or `||`. A view with a term the modeler does not read stays read-only.

A view the modeler adds gets the key `SystemLandscape`, `SystemContext-<id>`, `Containers-<id>` or `Components-<id>`, `include *` and `autoLayout tb 300 160`; it never adds or removes `autoLayout` in a view you wrote.

## Styles

`styles { … }` in the `views` block holds `element "<tag>" { … }` and `relationship "<tag>" { … }`. An element takes the styles of its tags in their order, and the last one wins. Colours are `#rrggbb` or an HTML colour name.

| Style                  | The modeler draws                                                                                                           | Kept, not drawn                                                        |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `element "<tag>"`      | `shape`, `background`, `stroke`, `color` or `colour`, `strokeWidth`, `width`, `height`, `border`, `metadata`, `description` | `opacity`, `fontSize`, `icon`, `iconPosition`                          |
| `relationship "<tag>"` | `color` or `colour`, `opacity`, `thickness`, `dashed`, `style`, `metadata`, `description`                                   | `position`, `width`, `fontSize`, `routing` other than `Direct`, `jump` |

Without a style, a person is drawn as a person and every other element as a monochrome box. The shapes are `Box`, `RoundedBox`, `Circle`, `Ellipse`, `Hexagon`, `Diamond`, `Cylinder`, `Pipe`, `Person`, `Folder`, `WebBrowser`, `Window`, `MobileDevicePortrait`, `MobileDeviceLandscape` and `Component`. Boundaries take the styles of the tags `Boundary`, `Boundary:SoftwareSystem` and `Boundary:Container`. A `dark { … }` block is kept and not drawn, and `terminology { … }` renames the type line.

New workspaces start with the classic C4 colours, the first five element styles of the example above; **Model › Apply C4 colours** writes them into an existing workspace.

## Where the modeler keeps the layout

The modeler stores positions in the view's own `properties` block, which Structurizr keeps and ignores.

```structurizr
workspace "Coffee Subscription" {
    model {
        subscriber = person "Subscriber"
        shop = softwareSystem "Coffee Shop"
        subscribes = subscriber -> shop "Subscribes with"
    }
    views {
        systemLandscape "SystemLandscape" {
            include *
            properties {
                "c4modeler.element.shop" "400,0,320,200"
                "c4modeler.element.subscriber" "0,0"
                "c4modeler.relationship.subscribes" "200,300 301,300"
            }
        }
    }
}
```

| Key                                | Value                                                                                             |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- |
| `"c4modeler.element.<identifier>"` | `"x,y"`, the top left corner; `"x,y,width,height"` when the size differs from the shape's default |
| `"c4modeler.relationship.<key>"`   | `"x1,y1 x2,y2 …"`, the bends of the line, without its ends; no key for a straight line            |

- Values are whole numbers, 8 for every 15 of Structurizr's pixels: its 450 × 300 box is 240 × 160 here.
- A relationship's key is its identifier, else `<source>-><destination>` for the only unnamed relationship between the two, else `implied:<source>-><destination>`.
- The keys are sorted, one per line, in the view's last `properties` block.
- A view without `c4modeler.element` keys is laid out automatically in its `autoLayout` direction; the first move or resize writes every element's position.

## What the modeler keeps as written

Everything the modeler does not draw stays byte for byte, for Structurizr to read:

| In the file                                                                         | In the modeler                                                               |
| ----------------------------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| `deploymentEnvironment`, `deploymentNode`, `infrastructureNode`, instances          | kept; deleting an element removes its instances                              |
| dynamic, deployment, filtered, custom and image views                               | listed under **Views…**, opened in the text only                             |
| `!include`, `workspace extends`                                                     | kept, not read, with a warning                                               |
| `!script`, `!plugin`, `!components`                                                 | kept, never run, with a warning                                              |
| `!elements`, `!relationships`                                                       | kept, not evaluated, with a warning; the fields they could set are read-only |
| `!const`, `!var` and `${NAME}`                                                      | read; a field set with a constant is read-only on the canvas                 |
| `archetypes { … }`                                                                  | read: an element takes its archetype's description, technology, tags         |
| `!docs`, `!adrs`, `!decisions`, `configuration { … }`, `properties`, `perspectives` | kept                                                                         |
| `theme`, `themes`, `fontSize`, `icon`                                               | kept, not drawn, with a note                                                 |

```structurizr
/*
 * Coffee subscription: where the API runs.
 */
workspace "Coffee Subscription" {

    !identifiers hierarchical

    model {
        # People first, then the systems.
        subscriber = person "Subscriber" "Orders a monthly box of coffee."
        shop = softwareSystem "Coffee Shop" {
            api = container "API" "Manages subscriptions." "Kotlin"
        }
        subscriber -> shop.api "Subscribes with" "HTTPS"

        live = deploymentEnvironment "Live" {
            deploymentNode "Cloud" "Runs the shop." "Amazon Web Services" {
                containerInstance shop.api
            }
        }
    }

    views {
        container shop "Containers-shop" {
            include *
            autoLayout lr
        }
    }
}
```

The comments and the deployment environment stay as they are.

## What a round trip keeps

Every edit changes only the statements it touches, never rewrites the file: comments, blank lines, indentation, line breaks, statement order and the way you wrote a value stay. Renaming an identifier renames it everywhere, layout keys included.

A file opens read-only only when its structure is ambiguous: unbalanced braces, an unterminated `/*` or `"""`, not exactly one `workspace`, a second `model` or `views`, a duplicate identifier or view key, or a misplaced element keyword. An unknown statement is a warning and stays as written.

## Where the rules come from

- The [`@miragon/c4-dsl` package](../../../modelers/c4/packages/dsl/README.md), which reads and edits the format, and [`@miragon/c4-schema-model`](../../../modelers/c4/packages/schema-model/README.md), with the views, the styles and [the layout format](../../../modelers/c4/packages/schema-model/README.md#the-layout-format). Both are on npm: [`@miragon/c4-dsl`](https://www.npmjs.com/package/@miragon/c4-dsl), [`@miragon/c4-schema-model`](https://www.npmjs.com/package/@miragon/c4-schema-model).
- The [Structurizr DSL language reference](https://docs.structurizr.com/dsl/language), for every keyword in full. The modeler follows Structurizr 6.2.4.
- The [examples](/examples#c4-model-a-bookshop): the bookshop workspace, as a file you can open.

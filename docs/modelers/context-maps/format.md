---
description: "The JSON format of Context Maps in .cm and .cm.json files: bounded contexts, subdomain types, relationship patterns and roles, with a complete example, and how the modeler imports and exports Context Mapper CML."
---

# The .cm format for Context Maps

A context map is a JSON file, saved as `.cm` or `.cm.json`, that the [Context Maps modeler](/modelers/context-maps) reads and writes. The web app also opens a plain `.json` file, VS Code a `*.cm.png` picture that holds a map. Context Mapper's `.cml` is imported and exported, never edited in place: see [Context Mapper CML](#context-mapper-cml).

## A complete map

```cm
{
  "version": 1,
  "title": "Online shop",
  "contexts": [
    {
      "id": "ctx_catalog",
      "label": "Catalog",
      "position": {
        "x": 40,
        "y": 80
      },
      "size": {
        "width": 200,
        "height": 110
      },
      "subdomainType": "core",
      "team": "Catalog Team"
    },
    {
      "id": "ctx_payments",
      "label": "Payments",
      "position": {
        "x": 40,
        "y": 320
      },
      "size": {
        "width": 200,
        "height": 110
      },
      "subdomainType": "generic",
      "team": "Platform Team",
      "description": "Card and invoice payments through an external provider."
    },
    {
      "id": "ctx_storefront",
      "label": "Storefront",
      "position": {
        "x": 400,
        "y": 200
      },
      "size": {
        "width": 200,
        "height": 110
      },
      "subdomainType": "supporting",
      "team": "Web Team"
    }
  ],
  "relationships": [
    {
      "id": "rel_catalog_storefront",
      "from": "ctx_catalog",
      "to": "ctx_storefront",
      "pattern": "upstream-downstream",
      "upstreamRoles": [
        "OHS",
        "PL"
      ],
      "downstreamRoles": [
        "ACL"
      ],
      "label": "product data",
      "implementationTechnology": "RESTful HTTP"
    },
    {
      "id": "rel_payments_storefront",
      "from": "ctx_payments",
      "to": "ctx_storefront",
      "pattern": "customer-supplier",
      "upstreamRoles": [
        "PL"
      ],
      "label": "checkout"
    }
  ]
}
```

This is the canonical form the modeler writes; you may write any order and layout, see [what a round trip keeps](#what-a-round-trip-keeps).

## The map

| Key             | Value                             | Without it             |
| --------------- | --------------------------------- | ---------------------- |
| `version`       | `1`, the version of the format    | read as version `1`    |
| `title`         | the map's title                   | `Untitled context map` |
| `contexts`      | the bounded contexts, see below   | no contexts            |
| `relationships` | the lines between them, see below | no relationships       |

An empty file opens as an empty map.

## Bounded contexts

| Field            | Value                                                                                                                             | Without it                         |
| ---------------- | --------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------- |
| `id`             | a non-empty string, unique among all contexts and relationships                                                                   | required                           |
| `label`          | the name in the box                                                                                                               | required, may be `""`              |
| `position`       | `{ "x": …, "y": … }`, the top left corner in pixels, may be negative                                                              | required                           |
| `size`           | `{ "width": …, "height": … }` in pixels, both above `0`                                                                           | required                           |
| `subdomainType`  | `core` (Core Domain, a star), `supporting` (Supporting Subdomain, an open hand) or `generic` (Generic Subdomain, a dotted circle) | unclassified, drawn white, no icon |
| `team`           | the owning team, shown at the bottom of the box                                                                                   | no team                            |
| `description`    | free text, shown on hover                                                                                                         | no description                     |
| `fill`, `stroke` | a hex colour `#rgb` or `#rrggbb`                                                                                                  | the colours of the subdomain type  |

## Relationships

| Field                      | Value                                                                        | Without it     |
| -------------------------- | ---------------------------------------------------------------------------- | -------------- |
| `id`                       | a non-empty string, unique among all contexts and relationships              | required       |
| `from`                     | a context id: the upstream side, or the first partner of a symmetric pattern | required       |
| `to`                       | a context id: the downstream side, or the second partner                     | required       |
| `pattern`                  | one of the five patterns below                                               | required       |
| `upstreamRoles`            | a list of `OHS` (Open Host Service) and `PL` (Published Language)            | no roles       |
| `downstreamRoles`          | a list of `ACL` (Anticorruption Layer) and `CF` (Conformist)                 | no roles       |
| `label`                    | a short name, shown on hover                                                 | no label       |
| `description`              | free text, shown on hover                                                    | no description |
| `implementationTechnology` | free text such as `RESTful HTTP`, as in CML                                  | no technology  |

A relationship stores no waypoints.

### Patterns

| `pattern`             | Name                | Abbr. | Direction                                 | Line                    |
| --------------------- | ------------------- | ----- | ----------------------------------------- | ----------------------- |
| `partnership`         | Partnership         | P     | symmetric                                 | indigo, thick solid     |
| `shared-kernel`       | Shared Kernel       | SK    | symmetric                                 | green, thick long-dash  |
| `customer-supplier`   | Customer-Supplier   | C/S   | `from` is the supplier, `to` the customer | orange, dash-dot        |
| `upstream-downstream` | Upstream-Downstream | U/D   | `from` is upstream, `to` downstream       | grey, thin solid        |
| `separate-ways`       | Separate Ways       | SW    | symmetric                                 | light grey, fine dotted |

## What the modeler checks

The modeler checks these rules of strategic DDD, most adopted from [Context Mapper](https://contextmapper.org/). A file that breaks one still opens and shows the finding in its problems list.

| Rule                                                                | Finding |
| ------------------------------------------------------------------- | ------- |
| `from` and `to` name contexts of the map                            | error   |
| a relationship does not connect a context to itself                 | error   |
| two contexts have at most one relationship between them, either way | error   |
| a symmetric pattern carries no roles                                | error   |
| a downstream end does not have both `ACL` and `CF`                  | error   |
| a customer-supplier relationship has no `CF`                        | error   |
| a customer-supplier relationship has no `OHS`                       | error   |
| a customer-supplier relationship has no `ACL`                       | warning |
| a core domain on the downstream end has no `CF`                     | warning |
| the two ends of a shared kernel do not name different `team` values | warning |

A file does not open when it is no JSON object, its `version` is above `1`, a field has the wrong type or a value outside the lists above, or an id is empty or used twice. The modeler names every problem at once, with its path such as `contexts.2.id`.

## What a round trip keeps

The modeler keeps every field, also unknown keys on the map, a context or a relationship, such as vendor extensions. It saves the canonical form, so the same map always gives the same bytes:

- the keys of each object in the order of the tables above, then the unknown keys sorted by name;
- the contexts and the relationships sorted by `id`, the roles of each end sorted by name;
- coordinates and sizes rounded to two decimals;
- empty optional fields left out: `team`, `description`, a relationship's `label`, a list of roles;
- `version` as `1`, two spaces of indentation, one line break at the end.

This file, with unknown keys on the map and on a context, is already canonical:

```cm
{
  "version": 1,
  "title": "Legacy billing",
  "contexts": [
    {
      "id": "ctx_billing",
      "label": "Billing",
      "position": {
        "x": 40,
        "y": 80
      },
      "size": {
        "width": 200,
        "height": 110
      },
      "subdomainType": "supporting",
      "owner": "Finance",
      "x-system": "SAP"
    },
    {
      "id": "ctx_ledger",
      "label": "Ledger",
      "position": {
        "x": 400,
        "y": 80
      },
      "size": {
        "width": 200,
        "height": 110
      }
    }
  ],
  "relationships": [
    {
      "id": "rel_ledger_billing",
      "from": "ctx_ledger",
      "to": "ctx_billing",
      "pattern": "upstream-downstream",
      "downstreamRoles": [
        "CF"
      ]
    }
  ],
  "x-reviewed": "2026-11"
}
```

## Context Mapper CML

The modeler converts the `ContextMap` block of [Context Mapper](https://contextmapper.org/)'s language CML to and from the format above. The web app imports a `.cml` file through **Import…** or a drop on the page, replacing the current map; in VS Code, **Context Maps: New Diagram from CML…** writes a new `.cm` file next to it. **Export as CML** writes the current map in both.

### What the import reads

```cml
/* The insurance landscape of the Context Mapper examples */
ContextMap InsuranceContextMap {
  type = SYSTEM_LANDSCAPE
  state = AS_IS

  contains CustomerManagement, PolicyManagement, RiskManagement, Printing

  CustomerManagement [U,OHS,PL]->[D,ACL] PolicyManagement {
    implementationTechnology = "RESTful HTTP"
  }
  PolicyManagement [SK]<->[SK] RiskManagement
  Printing [D,CF]<-[U,OHS] PolicyManagement
}

BoundedContext CustomerManagement {
  Aggregate Customers {
    Entity Customer {
      aggregateRoot
      String firstname
    }
  }
}
```

This imports as a map titled `InsuranceContextMap` with four contexts and three relationships, from these statements of the `ContextMap` block:

| In CML                                                     | In the map                                                                                         |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `ContextMap <Name>`                                        | the `title`; without a name `Imported context map`                                                 |
| `contains A, B`                                            | one context per name, as its `id` and `label`                                                      |
| `A [U,OHS,PL]->[D,ACL] B`, `B [D,ACL]<-[U,OHS] A`          | `upstream-downstream` with its roles; with an `S` upstream or a `C` downstream `customer-supplier` |
| `A [SK]<->[SK] B`, any other `<->`                         | `shared-kernel`, otherwise `partnership`                                                           |
| `A Customer-Supplier B` and the other keyword forms        | the named pattern, oriented by the keyword: in `A Customer-Supplier B`, `A` is the customer        |
| `// Separate Ways: A and B`                                | `separate-ways`, which CML has no pattern for                                                      |
| `implementationTechnology = "…"` in a one-way arrow's body | the relationship's `implementationTechnology`                                                      |

Roles are `OHS`, `PL`, `ACL` and `CF` (or `CONFORMIST`), in any case. A name that appears only in a relationship becomes a context too. CML holds no positions, so every context gets the size `200 × 110` in rows of three, without a subdomain type, and the relationships get the ids `rel_cml_1`, `rel_cml_2` and so on. The import skips everything else, such as `type`, `state` and the bodies of `BoundedContext` declarations, warns about unknown roles and unreadable arrows, and fails on a text without a `ContextMap` block.

### What the export writes

**Export as CML** writes the online shop map from the top of this page as:

```cml
ContextMap OnlineShop {
  type = SYSTEM_LANDSCAPE
  state = AS_IS

  contains CtxCatalog, CtxPayments, CtxStorefront

  CtxCatalog [U,OHS,PL]->[D,ACL] CtxStorefront {
    implementationTechnology = "RESTful HTTP"
  }
  CtxPayments [U,S,PL]->[D,C] CtxStorefront
}

BoundedContext CtxCatalog
BoundedContext CtxPayments
BoundedContext CtxStorefront
```

The map's name is its title in CamelCase, or `ContextMap` when the title does not start with a letter. A context's name is its `id`, or its `label` when the id is no identifier, in CamelCase as well and numbered when taken (`Catalog2`). Separate ways become the comment `// Separate Ways: A and B`, and every context gets an empty `BoundedContext` declaration. The export loses the positions, sizes, subdomain types, teams, descriptions and colours of the contexts, the labels and descriptions of the relationships, the technology of a symmetric relationship and every unknown key.

## Where the rules come from

- The [schema](../../../modelers/context-maps/packages/schema-model/src/schema.ts) that reads a file and checks the rules, the [types](../../../modelers/context-maps/packages/schema-model/src/types.ts), the [serializer](../../../modelers/context-maps/packages/schema-model/src/serialize.ts) that writes the canonical form and the [notation](../../../modelers/context-maps/packages/schema-model/src/notation-spec.ts), in the npm package [`@miragon/context-maps-schema-model`](https://www.npmjs.com/package/@miragon/context-maps-schema-model).
- The [CML import and export](../../../modelers/context-maps/packages/cml/README.md), in the npm package [`@miragon/context-maps-cml`](https://www.npmjs.com/package/@miragon/context-maps-cml).
- The [examples](/examples#context-maps-a-conference-event-planner): the conference event planner map, as a file you can open.

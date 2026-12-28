---
name: wardley-mapping
description: >-
  Explains Simon Wardley's mapping method, creates Wardley Maps from a strategic question (one map,
  or an overview linked to detail maps) and reviews maps with colour-coded feedback notes in the
  .wmap/.owm file. Use when creating, reviewing, splitting or improving a Wardley map or explaining
  its concepts; for the OWM text format use the `owm-dsl` skill.
---

# Wardley Mapping

A Wardley Map (Simon Wardley) is a **picture of a landscape**: a user and their need at the top,
the chain of components that need depends on beneath it, and every component placed by **how
evolved** it is, from novel (left) to commodity (right). Unlike a box-and-arrow diagram, position
carries meaning and things move, so you can reason about what will change and what to do about it.
This skill lets you (1) **explain** the method, (2) **create** a map from a strategic question and
(3) **review** a map and return actionable, colour-coded feedback.

## The map is a file: write it, never draw it

Maps live as plain-text `.wmap` (or `.owm`) files in the OWM DSL. The **Wardley Maps Modeler**
renders them: the VS Code extension (`miragon-gmbh.wardley-mapping-modeler`) opens them as a visual
editor, **Miragon AI Design** renders the file you write, and the web app
(https://wardley-maps.modeler.miragon.io) opens a saved `.wmap`/`.owm` file (**Menu → Open…** or
drag and drop) or a `#mz=` share link. It has no field to paste map text into.

- Creating or reviewing a map **always means writing the `.wmap` file directly**. Do not render it
  yourself: no React/HTML/SVG artifacts, no images, no ASCII drawings.
- Without a file system (plain chat), output the complete file in one fenced block and tell the
  user to save it as `<name>.wmap` and open or drop it in the web app or VS Code. If you can run
  Node, also give a share link (`owm-dsl` skill, "Opening the map").
- The **`owm-dsl` skill** (shipped alongside this one) owns the format: grammar, coordinates,
  decorators, layout, diagnostics, round-trip. Load it whenever you read or write a file.
- A scope too big for one map becomes an overview plus detail maps, each its own file, linked by a
  relative address (`details/fulfilment.wmap`) so the user clicks through
  (`references/linked-maps.md`). Whether a click follows the link depends on the host: the VS Code
  extension does, the web app does not.

## The two axes (always check these first)

- **Y: value chain / visibility.** Top = visible to the user, bottom = invisible plumbing. A
  component sits **above** what it depends on. The map is **anchored** by a user (`anchor`) with a
  need directly beneath. No user and no need = not a map yet, just a diagram.
- **X: evolution.** Left → right, driven by supply **and** demand competition: **Genesis →
  Custom-Built → Product (+rental) → Commodity (+utility)**. Things only move right over time. The
  modeler's stage boundaries are `0.17 / 0.40 / 0.70`: Genesis `0–0.17`, Custom-Built
  `0.17–0.40`, Product `0.40–0.70`, Commodity `0.70–1.0`.

Coordinates are `[visibility, maturity]`: **y first**, both `0..1`. Writing `[x, y]` out of habit
is the most common way to get a map wrong.

## Handling requests

| The user says…                        | Do this                                                                                                                                             |
| ------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| "What is evolution / doctrine / PST?" | Explain from `references/concepts.md` or `references/doctrine.md`. Show a tiny example as a fenced block in chat; never write it into the open map. |
| "Explain X on my map"                 | Explain X, then point at named components in the file. If X is absent (no `inertia` marked), say where it likely sits. Edit only when asked.        |
| "Create a Wardley map for X"          | Full workflow in `references/creating-maps.md` → write the `.wmap` → commentary in chat.                                                            |
| "Review / critique this map"          | `references/review-playbook.md` → add notes to the file → written assessment.                                                                       |
| "This map is too big" / "Split it"    | `references/linked-maps.md`: an overview plus detail maps, linked by relative address.                                                              |
| A map that links to other maps        | Ask for the whole set; review every map, then the set checks in `references/linked-maps.md`.                                                        |
| "What stage is X at?"                 | `references/evolution-assessment.md`: stage, maturity value, evidence.                                                                              |
| "Compare our map with the industry"   | Check placements against the usual suspects (`review-playbook.md` §3) and the context heuristics (`evolution-assessment.md`).                       |
| "Build or buy X?"                     | Assess the stage first; software components also `references/ai-era-patterns.md`.                                                                   |
| "Add / move / rename X"               | Edit the file in place (`owm-dsl` rules), keep every other line as it was; re-check links.                                                          |
| "Explain this map to me"              | Read the file and narrate top-down: user, need, chain, stages, movement, inertia.                                                                   |
| A screenshot or image of a map        | Ask for the file. If there is none, transcribe it into a `.wmap`, then confirm positions with the user before drawing conclusions.                  |

If the strategic question or the user is unclear, ask: the map's value comes from the user's
domain knowledge. If they want a quick draft anyway, state your assumptions in the commentary.

## Creating a map

1. **Purpose first:** the strategic question the map must answer, the user (anchor), their 1–4
   needs, the scope.
2. **Value chain backwards** from each need down to commodities. 8–15 components, noun names, every
   component linked, the chain ends in things you buy or rent. A scope that needs more becomes an
   overview with linked detail maps (`references/linked-maps.md`).
3. **Evolution, with evidence:** place each component by its market characteristics and write a
   one-sentence rationale per placement (`references/evolution-assessment.md`).
4. **Movement:** `evolve` arrows for expected moves (always rightward), `inertia` where resistance
   is real, `(build)`/`(buy)`/`(outsource)` where sourcing matters.
5. **Write and validate the file**, then **run the review below on your own map** before
   presenting it.
6. **Reply with a short strategic commentary**, with the template in `references/creating-maps.md`.

## Reviewing a map (the core job)

1. **Read the file** and build a mental model: anchors, components, links, positions, `evolve`
   arrows, decorators, pipelines, existing notes. Run the check script from the `owm-dsl` skill if
   you can. Diagnostics like `Link: "X" not found`, `Duplicate name "X"` or
   `Unknown statement "compnent"`, and lines the parser did not understand (non-comment
   `rawPassthrough`) are all review findings, not noise.
2. **Structure:** user and need at the top? Dependencies pointing down? Links to names that don't
   exist, orphans, cycles? Does the chain reach commodities? Does the map link to other maps
   (`url` lines with a relative address)? Then review the set (`references/linked-maps.md`).
3. **Evolution:** is each stage realistic? Commodities placed too far left (compute, storage,
   payments, identity) are the classic error; differentiators drawn as commodities the dangerous
   one.
4. **Climate** (`references/concepts.md`): what will evolve, where inertia sits, what
   commoditisation will enable, which practices must co-evolve.
5. **Doctrine** (`references/doctrine.md`): user focus, appropriate methods per stage, duplication,
   inertia management, team structure (PST).
6. **Gameplay:** 1–3 concrete plays tied to specific components and their stage.
7. **Deliver two ways:** a short written assessment (**Strengths**, **Weaknesses & risks**,
   **Potential & plays**) and colour-coded notes in the file, next to the component they comment
   on.

`references/review-playbook.md` has every check, how to detect it and how to word the note.

## Colour convention for feedback notes

Notes take a colour override **after** the coordinates, spelt `(color #hex)`, in American spelling.
`(colour …)` is not recognised: the parser drops it (`Ignored text after the coordinates`) and the
note stays uncoloured. A `(color …)` before the coordinates is just note text. Use exactly these
values; they are the modeler's note palette, so the colour picker recognises them:

| Colour | Hex       | Meaning                                   |
| ------ | --------- | ----------------------------------------- |
| Green  | `#0B7A55` | Good: well placed, a genuine strength     |
| Amber  | `#92610A` | Watch: inertia risk, doubtful placement   |
| Red    | `#C92A2A` | Problem: misplaced, missing, broken link  |
| Blue   | `#2B50D4` | Info: neutral observation                 |
| Purple | `#6A3DB8` | Idea: opportunity, suggested play         |
| Teal   | `#0E8181` | Free: e.g. the user's own categories      |
| Pink   | `#C2185B` | Free                                      |
| Slate  | `#4A4A4A` | Neutral, de-emphasised (legend, metadata) |

```text
note Clear user need: good anchor [0.95, 0.78] (color #0B7A55)
note Compute is a commodity: rent it [0.05, 0.35] (color #C92A2A)
note Inertia likely: sunk cost [0.38, 0.4] (color #92610A)
note Expose as API: platform play [0.57, 0.7] (color #6A3DB8)
```

- **Preserve the user's map.** Only add notes. Every other line stays byte-identical.
- **Suggest moves, don't make them.** Say "evolve Kettle to ~0.6" in a note or the assessment;
  move components or add `evolve` arrows only when the user asks.
- **A few words per note**, centred ~0.06 above or below the component it comments on. Notes
  are drawn centred on their coordinates, component labels to the right of the circle. One colour
  per intent; detail goes in the written assessment.
- **No coordinates in note text.** The first `[n, n]` on a note line is its position and ends the
  text; the real coordinates after it are dropped with a diagnostic. Write "move to ~0.8", never
  "move to [0.6, 0.8]".

## Reference files (read on demand)

| File                                 | Read when                                                                            |
| ------------------------------------ | ------------------------------------------------------------------------------------ |
| `references/creating-maps.md`        | Creating a map: workflow, validation checklist, commentary template, worked examples |
| `references/review-playbook.md`      | Reviewing a map: every check, note placement and wording, a worked review            |
| `references/evolution-assessment.md` | Placing or questioning any component on the evolution axis                           |
| `references/concepts.md`             | Explaining the method; climatic patterns, strategy cycle, PST, gameplay              |
| `references/doctrine.md`             | Doctrine checks in a review; explaining doctrine                                     |
| `references/ai-era-patterns.md`      | Maps with software or AI components; build-vs-buy for software                       |
| `references/linked-maps.md`          | Splitting a map into an overview and detail maps; creating or reviewing such a set   |
| `assets/examples/*.wmap`             | Tea shop, SaaS platform, AI coding agent: complete maps to start from                |
| `assets/examples/online-grocery/`    | A linked set: an overview and two detail maps in `details/`                          |
| The **`owm-dsl` skill**              | Every time you read or write a `.wmap`/`.owm` file                                   |

Read only what the current step needs.

> Sources: the method content (evolution, climatic patterns, doctrine, gameplay, PST) follows Simon
> Wardley's _Wardley Maps_, shared under CC BY-SA 4.0. Workflow, evolution assessment, AI-era
> patterns and the examples are adapted from haberlah/wardley-mapping (MIT). See `THIRD-PARTY.md`
> at the plugin root.

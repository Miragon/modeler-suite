import { describe, expect, it } from "vitest";

import { PaletteEntries } from "./checks.js";
import {
  type CreateFacts,
  type PaletteDragFacts,
  PaletteColors,
  CreatedElement,
  PaletteDrag,
} from "./palette-checks.js";
import { type PaletteColorEntry, type PaletteColorFacts } from "./palette-facts.js";
import { type CanvasStateFacts, type ShapeFacts } from "./diagram-facts.js";

const ROLES = {
  text: "rgb(29, 29, 29)",
  interaktion: "rgb(51, 93, 229)",
  textLeise: "rgb(107, 102, 102)",
};

function colorEntry(overrides: Partial<PaletteColorEntry> = {}): PaletteColorEntry {
  return {
    action: "lasso-tool",
    group: "tools",
    pressed: false,
    disabled: false,
    hovered: false,
    color: ROLES.text,
    icon: { kind: "svg", color: ROLES.text },
    ...overrides,
  };
}

function colors(entries: PaletteColorEntry[]): PaletteColorFacts {
  return { roles: ROLES, entries };
}

describe("PaletteColors.problems", () => {
  it("tells tools from notation previews by group and action", () => {
    expect(PaletteEntries.isTool({ action: "lasso-tool", group: "tools" })).toBe(true);
    expect(PaletteEntries.isTool({ action: "space-tool", group: "edit" })).toBe(true);
    expect(PaletteEntries.isTool({ action: "drawing", group: "tools" })).toBe(true);
    expect(PaletteEntries.isTool({ action: "create.box", group: "shapes" })).toBe(false);
  });

  it("accepts text at rest and pressed, interaktion hovered, text-leise disabled", () => {
    expect(
      new PaletteColors(
        colors([
          colorEntry(),
          colorEntry({ action: "hand-tool", pressed: true }),
          colorEntry({
            action: "space-tool",
            hovered: true,
            color: ROLES.interaktion,
            icon: { kind: "::before", color: ROLES.interaktion },
          }),
          colorEntry({
            action: "drawing-tool",
            pressed: true,
            hovered: true,
            color: ROLES.interaktion,
            icon: { kind: "svg", color: ROLES.interaktion },
          }),
          colorEntry({
            action: "connect-tool",
            disabled: true,
            hovered: true,
            color: ROLES.textLeise,
            icon: null,
          }),
        ]),
      ).problems(),
    ).toEqual([]);
  });

  it("exempts notation previews, which keep their colours", () => {
    expect(
      new PaletteColors(
        colors([
          colorEntry({
            action: "create.box",
            group: "shapes",
            color: "rgb(255, 0, 0)",
            icon: null,
          }),
        ]),
      ).problems(),
    ).toEqual([]);
  });

  it("reports a renderer colour on the armed tool's icon and on a hovered entry", () => {
    expect(
      new PaletteColors(
        colors([
          colorEntry({ pressed: true, icon: { kind: "svg", color: "rgb(29, 30, 33)" } }),
          colorEntry({ action: "hand-tool", hovered: true, color: ROLES.text, icon: null }),
          colorEntry({
            action: "space-tool",
            disabled: true,
            icon: { kind: "::before", color: ROLES.textLeise },
          }),
        ]),
      ).problems(),
    ).toEqual([
      'palette: the <svg> icon of tool "lasso-tool" pressed has color rgb(29, 30, 33), expected --cd-ui-text (rgb(29, 29, 29)); a renderer rule overrides the skin (guide §5.5)',
      'palette: tool "hand-tool" hovered has color rgb(29, 29, 29), expected --cd-ui-interaktion (rgb(51, 93, 229)) (guide §5.5)',
      'palette: tool "space-tool" aria-disabled has color rgb(29, 29, 29), expected --cd-ui-text-leise (rgb(107, 102, 102)) (guide §5.5)',
    ]);
  });
});

function shape(id: string, overrides: Partial<ShapeFacts> = {}): ShapeFacts {
  return {
    id,
    selected: false,
    transform: "matrix(1 0 0 1 100 100)",
    size: { width: 120, height: 80 },
    box: { left: 580, top: 410, width: 120, height: 80 },
    client: { x: 640, y: 450 },
    hit: true,
    ...overrides,
  };
}

const CANVAS: CanvasStateFacts = {
  focusInCanvas: true,
  focused: "svg",
  contextPadEntries: [],
  textFields: [],
};

function created(overrides: Partial<CreateFacts> = {}): CreateFacts {
  return {
    entry: "create.box",
    before: [shape("a")],
    after: [shape("a"), shape("b", { selected: true })],
    canvas: CANVAS,
    free: { left: 24, top: 88, right: 1256, bottom: 836 },
    ...overrides,
  };
}

describe("CreatedElement.problems", () => {
  it("accepts one selected element centred in the free rectangle, the canvas focused", () => {
    expect(new CreatedElement(created()).problems()).toEqual([]);
  });

  it("reports an Enter that places nothing, or more than one element", () => {
    expect(new CreatedElement(created({ after: [shape("a")] })).problems()).toEqual([
      'create: Enter on palette entry "create.box" added no element; Enter on a creating entry places it in the centre of the free rectangle (guide §5.5)',
    ]);
    expect(
      new CreatedElement(created({ after: [shape("a"), shape("b"), shape("c")] })).problems(),
    ).toEqual([
      'create: Enter on palette entry "create.box" added 2 elements (b, c), expected exactly one',
    ]);
  });

  it("wants the new element selected, the canvas focused and the centre in the free rectangle", () => {
    expect(
      new CreatedElement(
        created({
          after: [shape("a"), shape("b", { box: { left: 0, top: 0, width: 40, height: 40 } })],
          canvas: {
            ...CANVAS,
            focusInCanvas: false,
            focused: 'div.entry[data-action="create.box"]',
          },
        }),
      ).problems(),
    ).toEqual([
      'create: the new element "b" is not selected (guide §5.5)',
      'create: after Enter on palette entry "create.box" the focus is on div.entry[data-action="create.box"], expected the canvas (its <svg> or the label editor, guide §5.5)',
      'create: the new element "b" is centred at (20, 20)px, outside the free rectangle 24–1256 × 88–836px (guide §5.5, §5.9)',
    ]);
  });

  it("allows the geometry tolerance at the free rectangle's edge", () => {
    const atEdge = shape("b", { selected: true, box: { left: 3, top: 67, width: 40, height: 40 } });
    expect(new CreatedElement(created({ after: [shape("a"), atEdge] })).problems()).toEqual([]);
  });

  it("reports a new element the document does not hold, and checks nothing without documentState", () => {
    expect(new CreatedElement(created({ documentChanged: true })).problems()).toEqual([]);
    expect(new CreatedElement(created({ documentChanged: false })).problems()).toEqual([
      'create: Enter on palette entry "create.box" placed "b" but left documentState as it was; the host would not save it',
    ]);
  });
});

const UNDER_DROP = { left: 580, top: 410, width: 120, height: 80 };

function dragged(overrides: Partial<PaletteDragFacts> = {}): PaletteDragFacts {
  return {
    entry: "create.box",
    drop: { x: 640, y: 450 },
    before: [shape("a", { box: { left: 100, top: 120, width: 120, height: 80 } })],
    after: [
      shape("a", { box: { left: 100, top: 120, width: 120, height: 80 } }),
      shape("b", { box: UNDER_DROP }),
    ],
    free: { left: 24, top: 88, right: 1256, bottom: 836 },
    diagram: {
      drop: { x: 740, y: 330 },
      added: { left: 680, top: 290, width: 120, height: 80 },
      scale: 1,
    },
    documentChanged: true,
    ...overrides,
  };
}

describe("PaletteDrag.problems", () => {
  it("accepts one element under the drop point that changed the document", () => {
    expect(new PaletteDrag(dragged()).problems()).toEqual([]);
  });

  it("reports a drop that adds nothing, or more than one element", () => {
    expect(new PaletteDrag(dragged({ after: dragged().before })).problems()).toEqual([
      'palette drag: dragging palette entry "create.box" to (640, 450)px added no element',
    ]);
    expect(
      new PaletteDrag(dragged({ after: [...dragged().after, shape("c")] })).problems(),
    ).toEqual([
      'palette drag: dragging palette entry "create.box" to (640, 450)px added 2 elements (b, c), expected exactly one',
    ]);
  });

  it("reports an element away from the drop point in the diagram", () => {
    const away = {
      drop: { x: 740, y: 330 },
      added: { left: 940, top: 290, width: 120, height: 80 },
      scale: 1,
    };
    expect(new PaletteDrag(dragged({ diagram: away })).problems()).toEqual([
      'palette drag: dragging palette entry "create.box" to (640, 450)px placed "b" at 940–1060 × 290–370 in diagram units, away from the drop point (740, 330); a dropped element lies under the pointer',
    ]);
  });

  it("allows a raster's few pixels on the screen, in diagram units at the view's scale", () => {
    const snapped = { left: 750, top: 340, width: 40, height: 40 };
    expect(
      new PaletteDrag(
        dragged({ diagram: { drop: { x: 740, y: 330 }, added: snapped, scale: 1 } }),
      ).problems(),
    ).toEqual([]);
    expect(
      new PaletteDrag(
        dragged({ diagram: { drop: { x: 740, y: 330 }, added: snapped, scale: 2 } }),
      ).problems(),
    ).toHaveLength(1);
  });

  it("takes the element where the view left it after the drop, as long as the diagram holds it under the drop point", () => {
    const scrolledAway = shape("b", { box: { left: 380, top: 410, width: 120, height: 80 } });
    expect(
      new PaletteDrag(dragged({ after: [...dragged().before, scrolledAway] })).problems(),
    ).toEqual([]);
  });

  it("takes an element in a slot of its own anywhere in the free rectangle, not outside it", () => {
    const inSlot = shape("b", { box: { left: 900, top: 600, width: 120, height: 80 } });
    expect(
      new PaletteDrag(
        dragged({ placement: "slot", after: [...dragged().before, inSlot] }),
      ).problems(),
    ).toEqual([]);
    const outsideFree = shape("b", { box: { left: 0, top: 0, width: 20, height: 20 } });
    expect(
      new PaletteDrag(
        dragged({ placement: "slot", after: [...dragged().before, outsideFree] }),
      ).problems(),
    ).toEqual([
      'palette drag: dragging palette entry "create.box" to (640, 450)px placed "b" at 0–20 × 0–20px, outside the free rectangle 24–1256 × 88–836px',
    ]);
  });

  it("reports an element the document does not hold, and checks nothing without documentState", () => {
    expect(new PaletteDrag(dragged({ documentChanged: false })).problems()).toEqual([
      'palette drag: dragging palette entry "create.box" to (640, 450)px drew "b" but left documentState as it was; the host would not save it',
    ]);
    expect(new PaletteDrag(dragged({ documentChanged: undefined })).problems()).toEqual([]);
  });
});

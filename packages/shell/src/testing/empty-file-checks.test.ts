import { describe, expect, it } from "vitest";

import {
  EMPTY_DOCUMENTS,
  type FirstElementFacts,
  EmptyDocuments,
  EmptyView,
  EmptyHint,
  EmptyNotInvalid,
  FirstElement,
  LastElement,
} from "./empty-file-checks.js";
import type { EmptyHintFacts, EmptyViewFacts } from "./empty-file-facts.js";
import type { ShapeFacts } from "./diagram-facts.js";
import type { Rectangle } from "./geometry.js";

/** The free rectangle at 1280 × 900 in an IDE host: 88 top, 24 at the sides, 64 bottom. Centre (640, 462). */
const FREE: Rectangle = { left: 24, top: 88, right: 1256, bottom: 836 };

/** The hint's line, 260 × 20, centred on (640, 462). */
function hint(overrides: Partial<EmptyHintFacts> = {}): EmptyHintFacts {
  return {
    visible: true,
    text: "Pick a tool from the palette to start.",
    content: { left: 510, top: 452, width: 260, height: 20 },
    actions: [],
    startScreen: false,
    ...overrides,
  };
}

const AT_100: EmptyViewFacts = { zoom: 100, fitDisabled: true, view: "1 0 0 1 0 0" };
const PLOT_FITTED: EmptyViewFacts = { zoom: 96, fitDisabled: false, view: "0.96 0 0 0.96 40 90" };

/** A 120 × 80 element centred on (640, 462). */
function element(id: string, overrides: Partial<ShapeFacts> = {}): ShapeFacts {
  return {
    id,
    selected: true,
    transform: "matrix(1 0 0 1 580 422)",
    size: { width: 120, height: 80 },
    box: { left: 580, top: 422, width: 120, height: 80 },
    client: { x: 640, y: 462 },
    hit: true,
    ...overrides,
  };
}

function placed(overrides: Partial<FirstElementFacts> = {}): FirstElementFacts {
  return {
    entry: "create.box",
    before: [],
    after: [element("box_1")],
    hint: hint({ visible: false, content: null, text: "" }),
    viewBefore: AT_100,
    viewAfter: AT_100,
    free: FREE,
    ...overrides,
  };
}

describe("EmptyDocuments.required and EmptyDocuments.skips", () => {
  it("open the empty diagram first, then the file of zero bytes", () => {
    expect(EMPTY_DOCUMENTS).toEqual(["empty", "blank"]);
  });

  it("need the file of zero bytes only in the IDE host", () => {
    expect(new EmptyDocuments("ide").required()).toEqual(["empty", "blank"]);
    expect(new EmptyDocuments("web").required()).toEqual(["empty"]);
    expect(new EmptyDocuments("embedded").required()).toEqual(["empty"]);
  });

  it("skip each reserved key the harness lacks with hook documents", () => {
    expect(new EmptyDocuments("ide").skips([])).toEqual([
      {
        hook: "documents",
        reason:
          'documents has no "empty": the empty diagram (100 %, the empty-file hint in the middle of the free rectangle, gone with the first element) was not verified',
      },
      {
        hook: "documents",
        reason:
          'documents has no "blank": a file of zero bytes, an empty file and not an invalid one, was not verified',
      },
    ]);
    expect(
      new EmptyDocuments("ide").skips(["empty", "dark-style"]).map((skip) => skip.reason),
    ).toEqual([
      'documents has no "blank": a file of zero bytes, an empty file and not an invalid one, was not verified',
    ]);
    expect(new EmptyDocuments("web").skips(["empty"])).toEqual([]);
    expect(new EmptyDocuments("embedded").skips(["blank"]).map((skip) => skip.hook)).toEqual([
      "documents",
    ]);
  });
});

describe("sameView", () => {
  it("takes a pixel of translation and a thousandth of scale as the same view", () => {
    expect(EmptyView.sameView("1 0 0 1 10 20", "1 0 0 1 10.8 19.2")).toBe(true);
    expect(EmptyView.sameView("0.96 0 0 0.96 40 90", "0.9605 0 0 0.9605 40 90")).toBe(true);
    expect(EmptyView.sameView(null, null)).toBe(true);
  });

  it("tells a moved or rescaled view apart", () => {
    expect(EmptyView.sameView("1 0 0 1 10 20", "1 0 0 1 12 20")).toBe(false);
    expect(EmptyView.sameView("1 0 0 1 10 20", "1.18 0 0 1.18 10 20")).toBe(false);
    expect(EmptyView.sameView("1 0 0 1 10 20", null)).toBe(false);
  });
});

describe("EmptyView.problems", () => {
  it("passes an empty diagram at 100 % with Fit disabled", () => {
    expect(new EmptyView(AT_100).problems(undefined)).toEqual([]);
  });

  it("fails an empty diagram the import left zoomed", () => {
    expect(new EmptyView({ ...AT_100, zoom: 118 }).problems(undefined)).toEqual([
      "zoom: the empty diagram opens at 118%, expected 100 %: with nothing to fit (Fit is aria-disabled) it opens at 100 %, without a fit (guide §5.9, §13.5)",
    ]);
  });

  it("passes a plot that always counts when it opened fitted: Fit keeps the view", () => {
    expect(new EmptyView(PLOT_FITTED).problems(PLOT_FITTED)).toEqual([]);
    expect(
      new EmptyView(PLOT_FITTED).problems({
        ...PLOT_FITTED,
        view: "0.96 0 0 0.96 40.4 90",
      }),
    ).toEqual([]);
  });

  it("fails a plot that did not open fitted: Fit moves the view", () => {
    expect(
      new EmptyView({ zoom: 100, fitDisabled: false, view: "1 0 0 1 0 0" }).problems({
        ...PLOT_FITTED,
        zoom: 50,
        view: "0.5 0 0 0.5 140 87",
      }),
    ).toEqual([
      "zoom: Fit is enabled, so the content bounds hold a plot that always counts, but the empty diagram did not open fitted to it: a click on Fit moved the view from 100% to 50% (guide §5.9, §13.5)",
    ]);
    expect(
      new EmptyView(PLOT_FITTED).problems({
        ...PLOT_FITTED,
        view: "0.96 0 0 0.96 60 90",
      }),
    ).toEqual([
      "zoom: Fit is enabled, so the content bounds hold a plot that always counts, but the empty diagram did not open fitted to it: a click on Fit moved the view from 96% to 96% (guide §5.9, §13.5)",
    ]);
  });

  it("fails without a readout", () => {
    expect(new EmptyView({ ...AT_100, zoom: null }).problems(undefined)).toEqual([
      'zoom: no readout [data-zoom="actual"] showing a percentage',
    ]);
  });
});

describe("EmptyHint.problems", () => {
  it("asks for no hint from a modeler whose empty canvas explains itself", () => {
    const none = hint({ visible: false, content: null, text: "" });
    expect(
      new EmptyHint({
        hint: none,
        free: FREE,
        host: "ide",
        lang: "en",
        expected: "none",
      }).problems(),
    ).toEqual([]);
    expect(
      new EmptyHint({
        hint: hint(),
        free: FREE,
        host: "web",
        lang: "en",
        expected: "none",
      }).problems(),
    ).toEqual([
      'hint: the empty-file hint (.cd-shell-hint) shows, although the modeler\'s empty canvas explains itself (emptyHint: "none")',
    ]);
  });

  it("passes the hint in the middle of the free rectangle, with Insert example outside the web app", () => {
    expect(new EmptyHint({ hint: hint(), free: FREE, host: "ide", lang: "en" }).problems()).toEqual(
      [],
    );
    expect(
      new EmptyHint({
        hint: hint({
          actions: ["Insert example"],
          content: { left: 510, top: 428, width: 260, height: 68 },
        }),
        free: FREE,
        host: "embedded",
        lang: "en",
      }).problems(),
    ).toEqual([]);
    expect(new EmptyHint({ hint: hint(), free: FREE, host: "web", lang: "en" }).problems()).toEqual(
      [],
    );
  });

  it("allows a pixel off the middle and no more", () => {
    const content = { left: 511, top: 453, width: 260, height: 20 };
    expect(
      new EmptyHint({
        hint: hint({ content }),
        free: FREE,
        host: "ide",
        lang: "en",
      }).problems(),
    ).toEqual([]);
    expect(
      new EmptyHint({
        hint: hint({ content: { ...content, top: 464 } }),
        free: FREE,
        host: "ide",
        lang: "en",
      }).problems(),
    ).toEqual([
      "hint: its content is centred at (641, 474)px, expected the middle of the free rectangle at (640, 462)px (guide §5.9, §13.5)",
    ]);
  });

  it("fails a missing hint, naming the web app's rule there", () => {
    const missing = hint({ visible: false, text: "", content: null });
    expect(
      new EmptyHint({ hint: missing, free: FREE, host: "ide", lang: "en" }).problems(),
    ).toEqual([
      'hint: no visible empty-file hint (.cd-shell-hint) on the empty diagram; it says "Pick a tool from the palette to start." in the middle of the free rectangle (guide §13.5)',
    ]);
    expect(
      new EmptyHint({ hint: missing, free: FREE, host: "web", lang: "en" }).problems(),
    ).toEqual([
      'hint: no visible empty-file hint (.cd-shell-hint) on the empty diagram; it says "Pick a tool from the palette to start." in the middle of the free rectangle (guide §8, §13.5)',
    ]);
  });

  it("fails another text and a hint that shows nothing", () => {
    expect(
      new EmptyHint({
        hint: hint({ text: "Start here" }),
        free: FREE,
        host: "ide",
        lang: "en",
      }).problems(),
    ).toEqual([
      'hint: reads "Start here", expected "Pick a tool from the palette to start." (guide §2, §13.5)',
    ]);
    expect(
      new EmptyHint({
        hint: hint({ content: null }),
        free: FREE,
        host: "ide",
        lang: "en",
      }).problems(),
    ).toEqual(["hint: .cd-shell-hint is visible but shows nothing (guide §13.5)"]);
  });

  it("fails Insert example in the web app and any other button elsewhere", () => {
    expect(
      new EmptyHint({
        hint: hint({ actions: ["Insert example"] }),
        free: FREE,
        host: "web",
        lang: "en",
      }).problems(),
    ).toEqual([
      'hint: shows "Insert example" in the web app; there it has no "Insert example", the File group\'s "Show example" opens the example (guide §8)',
    ]);
    expect(
      new EmptyHint({
        hint: hint({ actions: ["Insert example", "Tour"] }),
        free: FREE,
        host: "ide",
        lang: "en",
      }).problems(),
    ).toEqual([
      'hint: shows "Tour"; besides its line it holds only "Insert example" (guide §13.5)',
    ]);
  });

  it("compares the texts with English only in an English tool (guide §2)", () => {
    // guide §2's German row: "Wähle ein Werkzeug aus der Palette. · Beispiel einfügen"
    const german = hint({
      text: "Wähle ein Werkzeug aus der Palette.",
      actions: ["Beispiel einfügen"],
      content: { left: 510, top: 428, width: 260, height: 68 },
    });
    expect(new EmptyHint({ hint: german, free: FREE, host: "ide", lang: "de" }).problems()).toEqual(
      [],
    );
    expect(
      new EmptyHint({
        hint: german,
        free: FREE,
        host: "embedded",
        lang: "de-AT",
      }).problems(),
    ).toEqual([]);
    expect(new EmptyHint({ hint: german, free: FREE, host: "ide", lang: "en" }).problems()).toEqual(
      [
        'hint: reads "Wähle ein Werkzeug aus der Palette.", expected "Pick a tool from the palette to start." (guide §2, §13.5)',
        'hint: shows "Beispiel einfügen"; besides its line it holds only "Insert example" (guide §13.5)',
      ],
    );
  });

  it("still needs a line, at most one button and none in the web app in another language", () => {
    expect(
      new EmptyHint({
        hint: hint({ text: "" }),
        free: FREE,
        host: "ide",
        lang: "de",
      }).problems(),
    ).toEqual([
      'hint: its line (.cd-shell-hint-text) says nothing; it says "Pick a tool from the palette to start." in the tool\'s language (guide §2, §13.5)',
    ]);
    expect(
      new EmptyHint({
        hint: hint({
          text: "Wähle ein Werkzeug aus der Palette.",
          actions: ["Beispiel einfügen", "Tour"],
        }),
        free: FREE,
        host: "ide",
        lang: "de",
      }).problems(),
    ).toEqual([
      'hint: shows "Beispiel einfügen", "Tour"; besides its line it holds at most one button, "Insert example" in the tool\'s language (guide §2, §13.5)',
    ]);
    expect(
      new EmptyHint({
        hint: hint({ text: "Wähle ein Werkzeug aus der Palette.", actions: ["Beispiel einfügen"] }),
        free: FREE,
        host: "web",
        lang: "de",
      }).problems(),
    ).toEqual([
      'hint: shows "Beispiel einfügen" in the web app; there it has no "Insert example", the File group\'s "Show example" opens the example (guide §8)',
    ]);
  });

  it("fails a start screen card on the empty diagram", () => {
    expect(
      new EmptyHint({
        hint: hint({ visible: false, content: null, text: "", startScreen: true }),
        free: FREE,
        host: "web",
        lang: "en",
      }).problems(),
    ).toEqual([
      "start screen: the card still shows on the empty diagram; once it is gone the middle shows the empty-file hint (guide §8)",
      'hint: no visible empty-file hint (.cd-shell-hint) on the empty diagram; it says "Pick a tool from the palette to start." in the middle of the free rectangle (guide §8, §13.5)',
    ]);
    expect(
      new EmptyHint({
        hint: hint({ startScreen: true }),
        free: FREE,
        host: "ide",
        lang: "en",
      }).problems(),
    ).toEqual([
      "start screen: a start screen card in the ide host; it shows the empty-file hint instead (guide §13.5)",
    ]);
  });
});

describe("EmptyNotInvalid.problems", () => {
  it("passes an empty diagram without the invalid-file marks", () => {
    expect(new EmptyNotInvalid({ readOnly: false, status: null }).problems()).toEqual([]);
  });

  it("fails an empty file shown as an invalid one", () => {
    expect(
      new EmptyNotInvalid({
        readOnly: true,
        status: {
          tag: "div",
          description: 'div.cd-shell-status[data-chrome="status"]',
          attributes: { role: "alert" },
          text: "This file isn't a valid board right now.",
          visible: true,
          disabled: false,
        },
      }).problems(),
    ).toEqual([
      "invalid file: the empty diagram is read-only (data-readonly); an empty file is a new diagram, not an invalid one (guide §13.5)",
      'invalid file: the status box shows "This file isn\'t a valid board right now." on the empty diagram; an empty file is a new diagram, not an invalid one (guide §5.12, §13.5)',
    ]);
  });
});

describe("FirstElement.problems", () => {
  it("passes one element in the middle of the free rectangle that took the hint away", () => {
    expect(new FirstElement(placed()).problems()).toEqual([]);
  });

  it("accepts an element a grid snap moved by up to 12px", () => {
    const box = { left: 592, top: 410, width: 120, height: 80 };
    expect(new FirstElement(placed({ after: [element("box_1", { box })] })).problems()).toEqual([]);
    expect(
      new FirstElement(
        placed({ after: [element("box_1", { box: { ...box, left: 604 } })] }),
      ).problems(),
    ).toEqual([
      'first element: "box_1" is centred at (664, 450)px, expected the middle of the free rectangle at (640, 462)px, where the hint stood: Enter places it there while that spot is free (guide §5.5, §5.9)',
    ]);
  });

  it("measures the element by its own bounds, not by a label beside it", () => {
    // a Wardley component: a 24px circle in the middle, its name to the right
    const labelled = element("component_1", {
      box: { left: 628, top: 450, width: 100, height: 24 },
    });
    const bounds = { left: 628, top: 450, width: 24, height: 24 };
    expect(new FirstElement(placed({ after: [labelled], bounds })).problems()).toEqual([]);
    expect(new FirstElement(placed({ after: [labelled], bounds: null })).problems()).toEqual([
      'first element: "component_1" is centred at (678, 462)px, expected the middle of the free rectangle at (640, 462)px, where the hint stood: Enter places it there while that spot is free (guide §5.5, §5.9)',
    ]);
  });

  it("lets a notation with slots place the first element in its slot inside the free rectangle", () => {
    const inSlot = element("sticky_1", { box: { left: 300, top: 150, width: 120, height: 84 } });
    expect(new FirstElement(placed({ after: [inSlot], placement: "slot" })).problems()).toEqual([]);
    const outsideFree = element("sticky_1", {
      box: { left: 300, top: -200, width: 120, height: 84 },
    });
    expect(
      new FirstElement(placed({ after: [outsideFree], placement: "slot" })).problems(),
    ).toEqual([
      'first element: "sticky_1" is centred at (360, -158)px, outside the free rectangle; its slot must show without moving the view (guide §5.5, §5.9)',
    ]);
    expect(
      new FirstElement(placed({ after: [inSlot], placement: "slot", hint: hint() })).problems(),
    ).toEqual([
      'hint: still visible after Enter on palette entry "create.box" placed "sticky_1"; the hint goes with the first element (guide §13.5)',
    ]);
  });

  it("fails a hint that stays with the first element", () => {
    expect(new FirstElement(placed({ hint: hint() })).problems()).toEqual([
      'hint: still visible after Enter on palette entry "create.box" placed "box_1"; the hint goes with the first element (guide §13.5)',
    ]);
  });

  it("fails a view that moves when the first element is placed", () => {
    expect(
      new FirstElement(placed({ viewAfter: { ...AT_100, view: "1 0 0 1 -80 40" } })).problems(),
    ).toEqual([
      "view: placing the first element moved the view (100% before, 100% after); an element created on the canvas never fits (guide §5.9)",
    ]);
  });

  it("fails when Enter adds nothing or more than one element", () => {
    expect(new FirstElement(placed({ after: [] })).problems()).toEqual([
      'first element: Enter on palette entry "create.box" added no element, so the hint\'s leaving with the first element was not verified (guide §5.5)',
    ]);
    expect(
      new FirstElement(placed({ after: [element("box_1"), element("box_2")] })).problems(),
    ).toEqual([
      'first element: Enter on palette entry "create.box" added 2 elements (box_1, box_2), expected exactly one (guide §5.5)',
    ]);
  });

  it("counts only the elements Enter added, not a plot drawn as a shape", () => {
    const plot = element("plot", { box: { left: 0, top: 0, width: 1280, height: 900 } });
    expect(
      new FirstElement(placed({ before: [plot], after: [plot, element("box_1")] })).problems(),
    ).toEqual([]);
  });
});

describe("LastElement.problems", () => {
  it("passes the hint back in the middle once the last element is gone", () => {
    expect(
      new LastElement({ id: "box_1", removedBy: "Delete", hint: hint(), free: FREE }).problems(
        "web",
        "en",
      ),
    ).toEqual([]);
  });

  it("fails a hint that does not return", () => {
    expect(
      new LastElement({
        id: "box_1",
        removedBy: "Delete",
        hint: hint({ visible: false, content: null }),
        free: FREE,
      }).problems("ide", "en"),
    ).toEqual([
      'after Delete removed the last element: hint: no visible empty-file hint (.cd-shell-hint) on the empty diagram; it says "Pick a tool from the palette to start." in the middle of the free rectangle (guide §13.5)',
    ]);
  });

  it("fails when Delete keeps the element", () => {
    expect(
      new LastElement({ id: "box_1", removedBy: null, hint: hint(), free: FREE }).problems(
        "ide",
        "en",
      ),
    ).toEqual([
      'last element: Delete on the selected "box_1" kept it, so the hint\'s return on an emptied diagram was not verified',
    ]);
  });

  it("does not credit Delete when the Escape that closed the label editor removed the element", () => {
    expect(
      new LastElement({ id: "box_1", removedBy: "Escape", hint: hint(), free: FREE }).problems(
        "ide",
        "en",
      ),
    ).toEqual([
      'last element: Escape, pressed to close a label editor on the new "box_1", removed it, so Delete on the last element and the hint\'s return after it were not verified',
    ]);
  });

  it("reads the returned hint in the tool's language", () => {
    expect(
      new LastElement({
        id: "box_1",
        removedBy: "Delete",
        hint: hint({ text: "Wähle ein Werkzeug aus der Palette." }),
        free: FREE,
      }).problems("ide", "de"),
    ).toEqual([]);
  });
});

import { describe, expect, it } from "vitest";
import { LegalLine, PopoverKeySteps, PopoverState } from "./popover-checks.js";
import type { PopoverFacts } from "./web-facts.js";

describe("the problems list (guide §5.10)", () => {
  const container = { width: 1280, height: 900 };
  const open = (): PopoverFacts => ({
    pill: {
      attributes: { "aria-expanded": "true", "aria-haspopup": "dialog" },
      box: { left: 12, top: 820, width: 120, height: 40 },
      client: { x: 72, y: 840 },
      visible: true,
    },
    popover: {
      attributes: { role: "dialog", "aria-labelledby": "t" },
      box: { left: 12, top: 692, width: 320, height: 120 },
      visible: true,
      title: "Problems",
    },
    rows: [
      {
        button: true,
        height: 56,
        icon: true,
        text: "The box has no name. Box 1",
        client: { x: 0, y: 0 },
      },
      { button: false, height: 36, icon: true, text: "Two boxes overlap.", client: { x: 0, y: 0 } },
    ],
    focus: "popover",
    focused: "button.cd-shell-problem",
    focusedRow: { index: 0, inView: true },
  });

  it("accepts the list above the pill with labelled rows and the focus inside", () => {
    expect(new PopoverState(open()).openProblems(container, "en")).toEqual([]);
  });

  it("wants every legal link inside the legal line and the container (WCAG 1.4.10)", () => {
    const facts = {
      container: { width: 320, height: 700 },
      legal: { left: 12, top: 648, width: 296, height: 40 },
      links: [
        { text: "Impressum", box: { left: 150, top: 648, width: 66, height: 20 }, lines: [658] },
        { text: "Datenschutz", box: { left: 20, top: 668, width: 80, height: 20 }, lines: [678] },
      ],
      separators: [],
    };
    expect(new LegalLine(facts).reachProblems()).toEqual([]);
    const scrolled = {
      ...facts,
      legal: { left: 12, top: 668, width: 296, height: 20 },
      links: [
        { text: "Impressum", box: { left: 150, top: 668, width: 66, height: 20 }, lines: [678] },
        { text: "Datenschutz", box: { left: 268, top: 668, width: 80, height: 20 }, lines: [678] },
      ],
    };
    expect(new LegalLine(scrolled).reachProblems()).toEqual([
      'legal: [320px wide] "Datenschutz" is cut off or scrolled out of the legal line; it wraps instead (guide §5.10, WCAG 1.4.10)',
    ]);
    expect(new LegalLine({ ...facts, legal: null }).reachProblems()).toEqual([]);
  });

  it("wants a wrapped legal line broken between its entries, each separator with the link after it", () => {
    const facts = {
      container: { width: 320, height: 700 },
      legal: { left: 12, top: 648, width: 296, height: 40 },
      links: [
        {
          text: "© 2026 Miragon GmbH",
          box: { left: 20, top: 648, width: 130, height: 20 },
          lines: [658],
        },
        { text: "Impressum", box: { left: 168, top: 648, width: 66, height: 20 }, lines: [658] },
        { text: "Datenschutz", box: { left: 32, top: 668, width: 80, height: 20 }, lines: [678] },
      ],
      separators: [
        { centerY: 658, next: 1 },
        { centerY: 678, next: 2 },
      ],
    };
    expect(new LegalLine(facts).wrapProblems()).toEqual([]);
    expect(
      new LegalLine({
        ...facts,
        links: [facts.links[0]!, { ...facts.links[1]!, lines: [658, 678] }, facts.links[2]!],
        separators: [
          { centerY: 658, next: 1 },
          { centerY: 658, next: 2 },
        ],
      }).wrapProblems(),
    ).toEqual([
      'legal: [320px wide] "Impressum" breaks across 2 lines; the line wraps between its entries (guide §5.10)',
      'legal: [320px wide] the separator before "Datenschutz" ends the line above; each separator travels with the link after it (guide §5.10)',
    ]);
    expect(new LegalLine({ ...facts, legal: null }).wrapProblems()).toEqual([]);
  });

  it("wants every row reached by the keyboard and scrolled into the list", () => {
    const at = (index: number, inView = true) => ({ index, inView });
    expect(
      new PopoverKeySteps([
        { key: "Enter on the pill", expected: 0, focused: at(0) },
        { key: "ArrowDown", expected: 1, focused: at(1) },
        { key: "Home", expected: 0, focused: at(0) },
        { key: "End", expected: 1, focused: at(1) },
      ]).problems(2),
    ).toEqual([]);
    expect(
      new PopoverKeySteps([
        { key: "Enter on the pill", expected: 0, focused: null },
        { key: "ArrowDown", expected: 1, focused: at(0) },
        { key: "End", expected: 2, focused: at(2, false) },
      ]).problems(3),
    ).toEqual([
      "problems-popover: Enter on the pill reaches no row, expected row 1 of 3; the keyboard reads every row, text rows too (guide §5.10, WCAG 2.1.1)",
      "problems-popover: ArrowDown reaches row 1, expected row 2 of 3; the keyboard reads every row, text rows too (guide §5.10, WCAG 2.1.1)",
      "problems-popover: row 3 takes the focus on End but stays scrolled out of the list",
    ]);
  });

  it("reports role, modality, title, state, rows, focus and geometry", () => {
    const facts = open();
    facts.popover = {
      attributes: { role: "region", "aria-modal": "true" },
      box: { left: 14, top: 400, width: 340, height: 400 },
      visible: true,
      title: "Issues",
    };
    facts.pill!.attributes["aria-expanded"] = "false";
    facts.rows = [{ button: true, height: 30, icon: false, text: "Row", client: { x: 0, y: 0 } }];
    facts.focus = "pill";
    facts.focused = "button.cd-shell-problems";
    expect(new PopoverState(facts).openProblems(container, "en")).toEqual([
      'problems-popover: role "region", expected "dialog"',
      'problems-popover: aria-modal="true"; it is not modal',
      'problems-popover: titled "Issues", expected "Problems" (guide §5.10)',
      'problems: aria-expanded is "false" while the list is open, expected "true"',
      'problems-popover: the row "Row" is 30px high, at least 36px (guide §5.10)',
      'problems-popover: the row "Row" has no severity icon (guide §5.10)',
      "problems-popover: opening it leaves the focus on button.cd-shell-problems; it moves to the first row (API.md, Problems popover)",
      "problems-popover: left is 14px, expected 12px (±1px)",
      "problems-popover: bottom is 100px, expected 88px (±1px)",
      "problems-popover: width is 340px, at most 320px expected",
      "problems-popover: height is 400px, at most 320px expected",
    ]);
    expect(
      new PopoverState({ ...open(), popover: { ...open().popover!, title: null } }).openProblems(
        container,
        "de",
      ),
    ).toEqual(["problems-popover: not labelled by its title (aria-labelledby)"]);
    expect(new PopoverState({ ...open(), rows: [] }).openProblems(container, "en")).toEqual([
      "problems-popover: the list has no rows; show.problems passes items in the web host",
    ]);
    expect(new PopoverState({ ...open(), popover: null }).openProblems(container, "en")).toEqual([
      "problems-popover: a click on the pill shows no problems list (guide §5.10)",
    ]);
  });

  it("closes on Escape with the focus on the pill, on an outside click without, on a row to the canvas", () => {
    const closed = (focus: PopoverFacts["focus"]): PopoverFacts => ({
      ...open(),
      pill: { ...open().pill!, attributes: { "aria-expanded": "false" } },
      popover: { ...open().popover!, visible: false },
      focus,
      focused: focus,
    });
    expect(new PopoverState(closed("pill")).closedProblems("Escape")).toEqual([]);
    expect(new PopoverState(closed("canvas")).closedProblems("an outside click")).toEqual([]);
    expect(new PopoverState(closed("canvas")).closedProblems("a row with an element")).toEqual([]);
    expect(new PopoverState(open()).closedProblems("Escape")).toEqual([
      "problems-popover: Escape does not close the list",
      'problems: aria-expanded is "true" after Escape, expected "false"',
      "problems-popover: Escape leaves the focus on button.cd-shell-problem, expected the pill",
    ]);
    expect(new PopoverState(closed("pill")).closedProblems("an outside click")).toEqual([
      "problems-popover: an outside click moved the focus to the pill; it closes without moving the focus",
    ]);
    expect(new PopoverState(closed("other")).closedProblems("a row with an element")).toEqual([
      "problems-popover: a row with an element leaves the focus on other, expected the canvas",
    ]);
  });
});

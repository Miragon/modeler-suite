import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import {
  IdAllocator,
  PARSE_DIAGNOSTIC_CODES,
  STICKY_ID_PREFIXES,
  parseDSL,
  parseDSLWithDiagnostics,
  type ParseDiagnostic,
  type ParseDiagnosticCode,
} from "../src/index.js";

const UNREADABLE = "Couldn't read this line. It stays in the file unchanged.";
const PIN_ONLY = "Only an actor, a hotspot or a note takes (on …).";

interface Case {
  readonly name: string;
  readonly source: string;
  readonly expected: ParseDiagnostic;
}

/** Every site of the parser that reports a finding, each with the smallest board that reaches it. */
const CASES: readonly Case[] = [
  {
    name: "an unknown style",
    source: "title T\nstyle neon",
    expected: { line: 2, code: "style-unknown", message: UNREADABLE, text: "style neon" },
  },
  {
    name: "an unknown level",
    source: "title T\nlevel strategic",
    expected: { line: 2, code: "level-unknown", message: UNREADABLE, text: "level strategic" },
  },
  {
    name: "a sticky with malformed coordinates",
    source: "title T\nevent Broken [oops]",
    expected: {
      line: 2,
      code: "sticky-unreadable",
      message: UNREADABLE,
      text: "event Broken [oops]",
    },
  },
  {
    name: "a sticky without a name",
    source: "title T\ncommand [10, 20]",
    expected: { line: 2, code: "sticky-unreadable", message: UNREADABLE, text: "command [10, 20]" },
  },
  {
    name: "a note with malformed coordinates",
    source: "title T\nnote Kickoff [oops]",
    expected: {
      line: 2,
      code: "note-unreadable",
      message: UNREADABLE,
      text: "note Kickoff [oops]",
    },
  },
  {
    name: "a drawing with one point",
    source: "title T\nline [[1, 2]]",
    expected: { line: 2, code: "drawing-unreadable", message: UNREADABLE, text: "line [[1, 2]]" },
  },
  {
    name: "a sticky's unreadable id",
    source: "title T\nevent A [0, 0] (id a b)",
    expected: {
      line: 2,
      code: "id-unreadable",
      message:
        "Couldn't read the id “(id a b)”. An id has letters, digits, “_” or “-”, as in (id order_1).",
      text: "event A [0, 0] (id a b)",
    },
  },
  {
    name: "a note's unreadable id",
    source: "title T\nnote N [0, 0] (id n!)",
    expected: {
      line: 2,
      code: "id-unreadable",
      message:
        "Couldn't read the id “(id n!)”. An id has letters, digits, “_” or “-”, as in (id order_1).",
      text: "note N [0, 0] (id n!)",
    },
  },
  {
    name: "a drawing's unreadable id",
    source: "title T\nline [[1, 2], [3, 4]] (id d!)",
    expected: {
      line: 2,
      code: "id-unreadable",
      message:
        "Couldn't read the id “(id d!)”. An id has letters, digits, “_” or “-”, as in (id order_1).",
      text: "line [[1, 2], [3, 4]] (id d!)",
    },
  },
  {
    name: "an id the board keeps for itself",
    source: "title T\nevent B [10, 0] (id event-storming-root)",
    expected: {
      line: 2,
      code: "id-reserved",
      message:
        "The id “event-storming-root” belongs to the board itself, so this sticky got a new id.",
      text: "event B [10, 0] (id event-storming-root)",
    },
  },
  {
    name: "an id taken by an earlier element",
    source: "title T\nevent A [0, 0] (id x)\nnote N [10, 10] (id x)",
    expected: {
      line: 3,
      code: "id-duplicate",
      message: "The id “x” is already taken, so this note got a new id.",
      text: "note N [10, 10] (id x)",
    },
  },
  {
    name: "a sticky that is pinned",
    source: "title T\nevent A [0, 0]\nevent B [0, 0] (on A)",
    expected: {
      line: 3,
      code: "pin-not-allowed",
      message: `A event can't be pinned. ${PIN_ONLY}`,
      text: "event B [0, 0] (on A)",
    },
  },
  {
    name: "a drawing that is pinned",
    source: "title T\nevent A [0, 0]\nline [[1, 2], [3, 4]] (on A)",
    expected: {
      line: 3,
      code: "pin-not-allowed",
      message: `A drawing can't be pinned. ${PIN_ONLY}`,
      text: "line [[1, 2], [3, 4]] (on A)",
    },
  },
  {
    name: "a sticky with a size",
    source: "title T\npolicy P [0, 0] (size 10x10)",
    expected: {
      line: 2,
      code: "size-not-allowed",
      message: "A policy can't be resized. Only a note takes (size …).",
      text: "policy P [0, 0] (size 10x10)",
    },
  },
  {
    name: "a drawing with a size",
    source: "title T\nline [[1, 2], [3, 4]] (size 10x10)",
    expected: {
      line: 2,
      code: "size-not-allowed",
      message: "A drawing can't be resized. Only a note takes (size …).",
      text: "line [[1, 2], [3, 4]] (size 10x10)",
    },
  },
  {
    name: "a sticky with an alignment",
    source: "title T\nexternal E [0, 0] (align center middle)",
    expected: {
      line: 2,
      code: "align-not-allowed",
      message: "A external can't be aligned. Only a note takes (align …).",
      text: "external E [0, 0] (align center middle)",
    },
  },
  {
    name: "a drawing with an alignment",
    source: "title T\nline [[1, 2], [3, 4]] (align center middle)",
    expected: {
      line: 2,
      code: "align-not-allowed",
      message: "A drawing can't be aligned. Only a note takes (align …).",
      text: "line [[1, 2], [3, 4]] (align center middle)",
    },
  },
  {
    name: "a note's unreadable size",
    source: "title T\nnote N [0, 0] (size 0x0)",
    expected: {
      line: 2,
      code: "size-unreadable",
      message: "Couldn't read the size “(size 0x0)”. Write (size <w>x<h>) with positive numbers.",
      text: "note N [0, 0] (size 0x0)",
    },
  },
  {
    name: "a note's unreadable alignment",
    source: "title T\nnote N [0, 0] (align up)",
    expected: {
      line: 2,
      code: "align-unreadable",
      message:
        "Couldn't read the alignment “(align up)”. Write (align left|center|right top|middle|bottom).",
      text: "note N [0, 0] (align up)",
    },
  },
  {
    name: "a pin to a name that is not on the board",
    source: "title T\nactor A [0, 0] (on Ghost)",
    expected: {
      line: 2,
      code: "pin-host-not-found",
      message: "There's no “Ghost” on the board to pin this to.",
      text: "actor A [0, 0] (on Ghost)",
    },
  },
  {
    name: "a pin to an element that takes no pins",
    source: "title T\nactor A [0, 0]\nhotspot H [0, 0] (on A)",
    expected: {
      line: 3,
      code: "pin-host-not-allowed",
      message:
        "“A” is a actor. An actor, a hotspot or a note is pinned to an event, a command, an aggregate, a policy, a read model or an external system.",
      text: "hotspot H [0, 0] (on A)",
    },
  },
  {
    name: "an arrow from a name that is not on the board",
    source: "title T\nevent A [0, 0]\nGhost -> A",
    expected: {
      line: 3,
      code: "arrow-source-not-found",
      message: "This arrow starts at “Ghost”, which isn't on the board.",
      text: "Ghost -> A",
    },
  },
  {
    name: "an arrow to a name that is not on the board",
    source: "title T\nevent A [0, 0]\nA -> Ghost; later",
    expected: {
      line: 3,
      code: "arrow-target-not-found",
      message: "This arrow points to “Ghost”, which isn't on the board.",
      text: "A -> Ghost; later",
    },
  },
  {
    name: "an arrow to a note",
    source: "title T\nevent A [0, 0]\nnote N [0, 0]\nA -> #note_n",
    expected: {
      line: 4,
      code: "arrow-end-not-allowed",
      message: "“#note_n” is a note, and an arrow only connects stickies.",
      text: "A -> #note_n",
    },
  },
];

/**
 * The problems a code may end in: the vocabulary of the suite's grammar for finding codes,
 * `<subject>-<problem>` (CONTRIBUTING.md, "Finding codes"). A code with a problem that is not here
 * changes this list, and the grammar, on purpose.
 */
const PROBLEMS = [
  "unknown",
  "unreadable",
  "missing",
  "not-found",
  "duplicate",
  "repeated",
  "not-allowed",
  "misplaced",
  "ignored",
  "unclosed",
  "clamped",
  "replaced",
  "escaped",
  "reserved",
  "empty",
  "outside-limits",
  "not-whole-pixels",
] as const;

const BASE = "title T\nevent Y [0, 0]\nnote N [0, 0]\nactor P [0, 0]\nevent Taken [0, 0] (id x)";

const KEYWORDS = [
  "title",
  "style",
  "level",
  "event",
  "command",
  "actor",
  "aggregate",
  "policy",
  "readmodel",
  "external",
  "hotspot",
  "note",
  "line",
  "Ghost",
];

const BODIES = [
  "",
  "neon",
  "process",
  "X",
  "X [1, 2]",
  "X [oops]",
  "[1, 2]",
  "X [1, 2] (on Y)",
  "X [1, 2] (on P)",
  "X [1, 2] (on #note_n)",
  "X [1, 2] (on Ghost)",
  "X [1, 2] (size 10x10)",
  "X [1, 2] (size 0x0)",
  "X [1, 2] (align center middle)",
  "X [1, 2] (align up)",
  "X [1, 2] (id a b)",
  "X [1, 2] (id x)",
  "X [1, 2] (id __implicitroot_1)",
  "X (on Y)",
  "[[1, 2], [3, 4]]",
  "[[1, 2]]",
  "[[1, 2], [3, 4]] (on Y)",
  "[[1, 2], [3, 4]] (size 1x1)",
  "[[1, 2], [3, 4]] (align left top)",
  "[[1, 2], [3, 4]] (id x)",
  "[[1, 2], [3, 4]] (id !)",
  "-> Y",
  "-> Ghost",
  "-> #note_n",
];

const ARROWS = ["Y -> Ghost", "Ghost -> Y", "Y -> #note_n", "#note_n -> Y", "Y -> Y; again"];

/** Every keyword with every body behind a small board, and the arrows the board can draw. */
function corpus(): ParseDiagnostic[] {
  const lines = KEYWORDS.flatMap((keyword) => BODIES.map((body) => `${keyword} ${body}`));
  return [...lines, ...ARROWS].flatMap(
    (line) => parseDSLWithDiagnostics(`${BASE}\n${line}`).diagnostics,
  );
}

/** A message without what it quotes from the board: its kind's wording. */
function shape(message: string): string {
  return message
    .replace(/“[^”]*”/g, "“”")
    .replace(
      /\b(?:event|command|actor|aggregate|policy|readmodel|external|hotspot|note|drawing|sticky)\b/g,
      "<kind>",
    );
}

/** The first column of a Markdown file's table headed "Code", in its order. */
function documentedCodes(path: string): string[] {
  const text = readFileSync(new URL(path, import.meta.url), "utf8");
  const rows = /^\| Code +\|.*\n\|[-| ]+\|\n((?:\|.*\n)*)/m.exec(text)?.[1] ?? "";
  return [...rows.matchAll(/^\| `([^`]+)` +\|/gm)].map((match) => match[1]!);
}

describe("diagnostic codes", () => {
  it.each(CASES)("$name: $expected.code", ({ source, expected }) => {
    expect(parseDSLWithDiagnostics(source).diagnostics).toEqual([expected]);
  });

  it("names each code once", () => {
    expect(new Set(PARSE_DIAGNOSTIC_CODES).size).toBe(PARSE_DIAGNOSTIC_CODES.length);
  });

  it("names the subject first and ends in a problem of the suite's vocabulary", () => {
    const outsideTheGrammar = PARSE_DIAGNOSTIC_CODES.filter(
      (code) =>
        !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(code) ||
        !PROBLEMS.some((problem) => code.endsWith(`-${problem}`)),
    );
    expect(outsideTheGrammar).toEqual([]);
  });

  it("documents every code in the README and the storm-dsl skill, in the order of the list", () => {
    expect(documentedCodes("../README.md")).toEqual([...PARSE_DIAGNOSTIC_CODES]);
    expect(
      documentedCodes(
        "../../../plugins/event-storming-modeler/skills/storm-dsl/references/grammar.md",
      ),
    ).toEqual([...PARSE_DIAGNOSTIC_CODES]);
  });

  it("has a case for every code", () => {
    expect(new Set(CASES.map(({ expected }) => expected.code))).toEqual(
      new Set(PARSE_DIAGNOSTIC_CODES),
    );
  });

  it("emits only listed codes and reaches every one of them over a sweep of lines", () => {
    const emitted = new Set(corpus().map(({ code }) => code));
    const listed: ReadonlySet<string> = new Set(PARSE_DIAGNOSTIC_CODES);
    expect([...emitted].filter((code) => !listed.has(code))).toEqual([]);
    expect(emitted).toEqual(new Set(PARSE_DIAGNOSTIC_CODES));
  });

  it("gives a code one wording, and a wording one code but for a line that stays", () => {
    const shapesByCode = new Map<ParseDiagnosticCode, Set<string>>();
    const codesByShape = new Map<string, Set<ParseDiagnosticCode>>();
    for (const { code, message } of [...corpus(), ...CASES.map(({ expected }) => expected)]) {
      shapesByCode.set(code, (shapesByCode.get(code) ?? new Set()).add(shape(message)));
      codesByShape.set(shape(message), (codesByShape.get(shape(message)) ?? new Set()).add(code));
    }
    const sharedBy = <K, V>(groups: Map<K, Set<V>>) =>
      [...groups]
        .filter(([, members]) => members.size > 1)
        .map(([key, members]) => [key, [...members].sort()]);
    expect(sharedBy(shapesByCode)).toEqual([]);
    expect(sharedBy(codesByShape)).toEqual([
      [
        UNREADABLE,
        [
          "drawing-unreadable",
          "level-unknown",
          "note-unreadable",
          "sticky-unreadable",
          "style-unknown",
        ],
      ],
    ]);
  });
});

describe("the id allocator", () => {
  it("gives a board's stickies, notes and drawings the ids the parser gives them", () => {
    const lines = [
      ["event", "Order Placed"],
      ["event", "Order Placed"],
      ["command", "Place Order"],
      ["actor", "Customer"],
      ["aggregate", "Order"],
      ["policy", "Ship it"],
      ["readmodel", "Order Status"],
      ["external", "Payment Provider"],
      ["hotspot", "Double payment?"],
    ] as const;
    const source = [
      "title T",
      ...lines.map(([kind, label]) => `${kind} ${label} [0, 0]`),
      "note Kickoff [0, 0]",
      "note [0, 0]",
      "line [[1, 2], [3, 4]]",
      "event Kept [0, 0] (id kept)",
      "event broken [oops]",
      "event Kept [0, 0] (id kept)",
    ].join("\n");
    const ids = new IdAllocator();
    const allocated = [
      ...lines.map(([kind, label]) => ids.alloc(STICKY_ID_PREFIXES[kind]!, label)),
      ids.alloc("note", "Kickoff"),
      ids.alloc("note", "note"),
      ids.alloc("draw", "line"),
      ids.claim("kept") ? "kept" : ids.alloc(STICKY_ID_PREFIXES.event!, "Kept"),
      ids.claim("kept") ? "kept" : ids.alloc(STICKY_ID_PREFIXES.event!, "Kept"),
    ];
    expect(allocated).toEqual(parseDSL(source).elements.map((element) => element.id));
    expect(allocated.slice(0, 2)).toEqual(["event_order_placed", "event_order_placed_2"]);
    expect(allocated.slice(-4)).toEqual(["note_note", "draw_line", "kept", "event_kept"]);
  });

  it("refuses an id taken or kept by the board, and peeks without taking", () => {
    const ids = new IdAllocator();
    expect(ids.claim("x")).toBe(true);
    expect(ids.claim("x")).toBe(false);
    expect(ids.claim("event-storming-root")).toBe(false);
    expect(ids.claim("__implicitroot_1")).toBe(false);
    expect(ids.peek("event", "A")).toBe("event_a");
    expect(ids.peek("event", "A")).toBe("event_a");
    expect(ids.alloc("event", "A")).toBe("event_a");
    expect(ids.peek("event", "A")).toBe("event_a_2");
  });

  it("has a prefix for each of the eight sticky kinds", () => {
    expect(STICKY_ID_PREFIXES).toEqual({
      event: "event",
      command: "cmd",
      actor: "actor",
      aggregate: "agg",
      policy: "policy",
      readmodel: "read",
      external: "ext",
      hotspot: "hot",
    });
  });
});

describe("the built package", () => {
  const exportsOf = (entry: Record<string, unknown>) => ({
    codes: entry.PARSE_DIAGNOSTIC_CODES,
    prefixes: entry.STICKY_ID_PREFIXES,
    allocator: typeof entry.IdAllocator,
  });
  const expected = {
    codes: PARSE_DIAGNOSTIC_CODES,
    prefixes: STICKY_ID_PREFIXES,
    allocator: "function",
  };

  it("exports the codes and the id allocator from its ES module", async () => {
    const built = await import("@miragon/event-storming-dsl");
    expect(exportsOf(built)).toEqual(expected);
    expect(built.parseDSLWithDiagnostics("title T\nlevel strategic").diagnostics[0]?.code).toBe(
      "level-unknown",
    );
    expect(new built.IdAllocator().alloc("cmd", "Place Order")).toBe("cmd_place_order");
  });

  it("exports them from its CommonJS module", () => {
    const built = createRequire(import.meta.url)("@miragon/event-storming-dsl") as Record<
      string,
      unknown
    >;
    expect(exportsOf(built)).toEqual(expected);
  });
});

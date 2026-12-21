import { encodeBoard } from "@miragon/board-schema-model";
import { describe, expect, test } from "vitest";
import { BoardFile } from "../src/board-file.js";

const node = (type: string, more: Record<string, unknown>): Record<string, unknown> => ({
  kind: "node",
  type,
  x: 0,
  y: 0,
  width: 100,
  height: 80,
  z: "a",
  ...more,
});
const board = (elements: Record<string, Record<string, unknown>>): string =>
  encodeBoard({ meta: { title: "A board" }, elements });

describe("the name of a download", () => {
  test.each([
    ["team.board", "team.board"],
    ["Team Plan.board", "Team Plan.board"],
    // the suffix is told whatever its case, and kept as a board file has it
    ["TEAM.BOARD", "TEAM.board"],
    // a file that holds a board under another name keeps that name in front
    ["notes.txt", "notes.txt.board"],
    ["  spaced.board  ", "spaced.board"],
  ])("of %s is %s", (name, expected) => {
    expect(BoardFile.downloadName(name)).toBe(expected);
  });

  test.each([undefined, "", "   ", ".board"])("of a board without a name (%s)", (name) => {
    expect(BoardFile.downloadName(name)).toBe("untitled.board");
  });

  test("never carries a folder", () => {
    expect(BoardFile.downloadName("boards/team.board")).toBe("team.board");
    expect(BoardFile.downloadName("C:\\boards\\team.board")).toBe("team.board");
    expect(BoardFile.downloadName("boards/")).toBe("untitled.board");
  });
});

describe("a file as a board text", () => {
  test("a board is handed back as it is, canonical or not", () => {
    const text = board({ n_note: node("text", { text: "A note" }) });
    const reordered = text.split("\n").filter(Boolean).reverse().join("\n");

    expect(new BoardFile(text).textOf()).toEqual({ ok: true, text });
    expect(new BoardFile(reordered).textOf()).toEqual({ ok: true, text: reordered });
    // an empty file is a new board
    expect(new BoardFile("").textOf()).toEqual({ ok: true, text: "" });
  });

  test("another file is refused with the reader's reason", () => {
    expect(new BoardFile("title Tea Shop\n").textOf()).toEqual({
      ok: false,
      reason: "line 1 is no JSON",
    });
    expect(new BoardFile('{"id":"n_a","kind":"node"}\n').textOf()).toEqual({
      ok: false,
      reason: "the text has no header line: not a board file",
    });
  });
});

describe("what the page says of a file that is no board", () => {
  test("names the file, gives the reason as a sentence, and says what to check", () => {
    expect(BoardFile.unreadableFile("tea.owm", "line 1 is no JSON")).toBe(
      "Couldn't read “tea.owm”. Line 1 is no JSON. Check that it is a .board file.",
    );
    expect(
      BoardFile.unreadableFile("a.json", "the text has no header line: not a board file"),
    ).toBe(
      "Couldn't read “a.json”. The text has no header line: not a board file. Check that it is a .board file.",
    );
    expect(BoardFile.unreadableFile("a.board", "Ends in a stop.")).toBe(
      "Couldn't read “a.board”. Ends in a stop. Check that it is a .board file.",
    );
  });
});

describe("a board that holds nothing", () => {
  test("is one without an element, whatever its header says", () => {
    expect(new BoardFile("").holdsNothing()).toBe(true);
    expect(new BoardFile(board({})).holdsNothing()).toBe(true);
    expect(new BoardFile(encodeBoard({ meta: {}, elements: {} })).holdsNothing()).toBe(true);
  });

  test("is no board with an element, and no text that is no board", () => {
    expect(new BoardFile(board({ n_note: node("text", { text: "" }) })).holdsNothing()).toBe(false);
    expect(new BoardFile(board({ n_group: node("group", { text: "Group" }) })).holdsNothing()).toBe(
      false,
    );
    // what cannot be read is not known to be empty: it is kept
    expect(new BoardFile("not a board at all").holdsNothing()).toBe(false);
  });
});

describe("a board that shows files of its repository", () => {
  test("has a model or a picture that names one", () => {
    expect(
      new BoardFile(board({ n_model: node("model", { file: "models/tea.owm" }) })).namesFiles(),
    ).toBe(true);
    expect(
      new BoardFile(board({ n_logo: node("image", { file: "assets/logo.svg" }) })).namesFiles(),
    ).toBe(true);
  });

  test("is none of notes, groups and arrows, nor one whose nodes name no file", () => {
    expect(
      new BoardFile(
        board({
          n_note: node("text", { text: "models/tea.owm" }),
          n_group: node("group", { text: "Group" }),
          n_nameless: node("model", { file: "" }),
          n_none: node("image", {}),
          e_arrow: { kind: "edge", source: "n_note", target: "n_group", label: "assets/a.png" },
        }),
      ).namesFiles(),
    ).toBe(false);
    expect(new BoardFile("").namesFiles()).toBe(false);
    expect(new BoardFile("not a board at all").namesFiles()).toBe(false);
  });
});

describe("the pictures a board shows", () => {
  test("are the files of its image nodes, and of no other element", () => {
    const board = encodeBoard({
      meta: {},
      elements: {
        n_logo: node("image", { file: "assets/logo.svg" }),
        n_plan: node("image", { file: "assets/plan.png", parent: "n_group" }),
        n_again: node("image", { file: "assets/plan.png" }),
        n_model: node("model", { file: "models/tea.owm" }),
        n_note: node("text", { text: "assets/note.png" }),
        n_group: node("group", { text: "Pictures" }),
        // an image the canvas does not draw: it has no box
        n_broken: { kind: "node", type: "image", file: "assets/broken.png" },
        n_nameless: node("image", {}),
        e_arrow: { kind: "edge", source: "n_logo", target: "n_plan", label: "assets/label.png" },
      },
    });

    expect([...(new BoardFile(board).pictures() ?? [])].sort()).toEqual([
      "assets/logo.svg",
      "assets/plan.png",
    ]);
  });

  test("are none for a new board, and unknown for a text that is no board", () => {
    expect(new BoardFile("").pictures()).toEqual(new Set());
    expect(new BoardFile(encodeBoard({ meta: {}, elements: {} })).pictures()).toEqual(new Set());
    expect(new BoardFile("not a board at all").pictures()).toBeUndefined();
    expect(
      new BoardFile('{"format":"structured-model","version":99,"meta":{}}\n').pictures(),
    ).toBeUndefined();
  });
});

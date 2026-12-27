import { describe, it, expect } from "vitest";
import { parseDSL, parseDSLWithDiagnostics, serializeDSL } from "../src/index.js";
import { ALL_KINDS, ORDER_CHECKOUT } from "./support/example-boards.js";

describe("serializeDSL round-trip", () => {
  it("is stable for the full kind set (stickies/note/drawing)", () => {
    const once = serializeDSL(parseDSL(ALL_KINDS));
    const twice = serializeDSL(parseDSL(once));
    expect(twice).toBe(once);
  });

  it("is stable across two cycles (incl. spaces and punctuation in names)", () => {
    const once = serializeDSL(parseDSL(ORDER_CHECKOUT));
    const twice = serializeDSL(parseDSL(once));
    expect(twice).toBe(once);
  });

  it("the canonical Order Checkout example survives with 12 elements and 9 arrows", () => {
    const board = parseDSL(ORDER_CHECKOUT);
    expect(board.elements).toHaveLength(12);
    expect(board.edges).toHaveLength(9);
    // Fixed point after ONE canonicalization: parse -> serialize -> parse.
    const once = serializeDSL(board);
    const reparsed = parseDSL(once);
    expect(reparsed.elements).toHaveLength(12);
    expect(reparsed.edges).toHaveLength(9);
    expect(reparsed.elements.map((e) => e.label)).toEqual(board.elements.map((e) => e.label));
    expect(serializeDSL(reparsed)).toBe(once);
  });

  it("is stable for the canonical example with a level statement added", () => {
    const once = serializeDSL(parseDSL(ORDER_CHECKOUT + "\nlevel process"));
    expect(once.split("\n")[1]).toBe("level process");
    expect(serializeDSL(parseDSL(once))).toBe(once);
  });

  it("rounds coordinates to 3 decimals deterministically", () => {
    const board = parseDSL("title T\nevent X [100.00049, 200.0006]");
    const once = serializeDSL(board);
    expect(once).toContain("event X [100, 200.001]");
    expect(serializeDSL(parseDSL(once))).toBe(once);
  });
});

describe("serializeDSL – huge coordinates", () => {
  it("serializes magnitudes >= 1e21 without exponent notation", () => {
    const board = parseDSL("title T\nevent A [800, 300]\ncommand B [500, 600]\nA -> B");
    const far = {
      ...board,
      elements: board.elements.map((e) =>
        e.label === "A" ? { ...e, position: { x: 1e21, y: -3e22 } } : e,
      ),
    };
    const out = serializeDSL(far);
    expect(out).toContain("event A [1000000000000000000000, -30000000000000000000000]");
    expect(out).not.toMatch(/e\+/i);
    const round = parseDSL(out);
    expect(round.elements.find((e) => e.label === "A")?.position).toEqual({ x: 1e21, y: -3e22 });
    expect(round.edges).toHaveLength(1);
    expect(serializeDSL(round)).toBe(out);
  });

  it("round-trips a 24-digit coordinate literal to a fixed point (element and arrow survive)", () => {
    const src = "title T\nevent A [999999999999999999999999, 300]\ncommand B [500, 600]\nA -> B";
    const { board, diagnostics } = parseDSLWithDiagnostics(src);
    expect(diagnostics).toHaveLength(0);
    const once = serializeDSL(board);
    expect(once).not.toMatch(/e\+/i);
    const reparsed = parseDSL(once);
    expect(reparsed.elements).toHaveLength(2);
    expect(reparsed.edges).toHaveLength(1);
    expect(serializeDSL(reparsed)).toBe(once);
  });
});

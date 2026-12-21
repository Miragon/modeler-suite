import { beforeEach, describe, expect, it } from "vitest";
import { businessModelCanvasNotation } from "@miragon/business-model-canvas-dsl/notation";
import { DiagnosticSeverity, vscodeMock } from "./__mocks__/vscode";
import { CanvasDiagnostics } from "../src/diagnostics.js";
import { fakeDocument } from "./fakes";

beforeEach(() => vscodeMock.reset());

const lines = (...rows: string[]) => `${rows.join("\n")}\n`;

/** The fake document stands in for VS Code's, whose Uri the fake's only resembles. */
const asCanvasDocument = (doc: ReturnType<typeof fakeDocument>) =>
  doc as unknown as Parameters<CanvasDiagnostics["refresh"]>[0];

function problemsOf(text: string) {
  const doc = fakeDocument("/canvas.bmc", text);
  const counts = new CanvasDiagnostics().refresh(asCanvasDocument(doc));
  const [collection] = vscodeMock.diagnosticCollections();
  return { counts, diagnostics: collection!.get(doc.uri) ?? [] };
}

const at = (line: number, character: number) => expect.objectContaining({ line, character });

describe("CanvasDiagnostics", () => {
  it("finds nothing in the example or in a blank file", () => {
    expect(problemsOf(businessModelCanvasNotation.exampleText).counts).toEqual({
      count: 0,
      errors: 0,
    });
    expect(problemsOf("").diagnostics).toEqual([]);
  });

  it("puts a finding on the value its path names, also among fields of the same name", () => {
    const text = lines(
      "version: 1",
      "canvas:",
      "  version: x",
      "channels:",
      "  items:",
      "    - id: x",
      "      text: Shop",
      "    - id: x",
      "      text: Fair",
    );
    const { counts, diagnostics } = problemsOf(text);
    expect(counts).toEqual({ count: 1, errors: 1 });
    expect(diagnostics).toEqual([
      expect.objectContaining({
        message: 'channels.items[1].id: Duplicate sticky id "x", also at channels.items[0].',
        severity: DiagnosticSeverity.Error,
        source: "business-model-canvas",
        code: "item-id-duplicate",
        range: expect.objectContaining({ start: at(7, 10), end: at(7, 11) }),
      }),
    ]);
  });

  it("puts a missing field on the map that lacks it, a syntax error where it is", () => {
    const missing = lines("version: 1", "channels:", "  items:", "    - text: Shop");
    expect(problemsOf(missing).diagnostics).toEqual([
      expect.objectContaining({
        code: "item-id-missing",
        range: expect.objectContaining({ start: at(3, 6) }),
      }),
    ]);
    vscodeMock.reset();
    expect(problemsOf(lines("version: 1", "channels: [a, b")).diagnostics).toEqual([
      expect.objectContaining({
        code: "yaml-unreadable",
        severity: DiagnosticSeverity.Error,
        message: expect.stringMatching(/^The text is no YAML: /),
      }),
    ]);
  });

  it("warns at every comment, never at a # inside a text", () => {
    const text = lines(
      "# from the workshop",
      "version: 1",
      "channels:",
      "  items:",
      "    - id: shop # the web shop",
      '      text: "Shop #1"',
      "      color: '#F6C8B8'",
    );
    const { counts, diagnostics } = problemsOf(text);
    expect(counts).toEqual({ count: 2, errors: 0 });
    expect(diagnostics).toEqual([
      expect.objectContaining({
        code: "comment-ignored",
        severity: DiagnosticSeverity.Warning,
        message: "Comments are not kept when the canvas saves; write a note instead.",
        range: expect.objectContaining({ start: at(0, 0), end: at(0, 19) }),
      }),
      expect.objectContaining({
        code: "comment-ignored",
        range: expect.objectContaining({ start: at(4, 15), end: at(4, 29) }),
      }),
    ]);
  });

  it("marks an unknown colour as a warning at its value", () => {
    const text = lines(
      "version: 1",
      "channels:",
      "  items:",
      "    - id: x",
      "      text: Shop",
      "      color: teal",
    );
    expect(problemsOf(text).diagnostics).toEqual([
      expect.objectContaining({
        code: "item-color-unknown",
        severity: DiagnosticSeverity.Warning,
        range: expect.objectContaining({ start: at(5, 13), end: at(5, 17) }),
      }),
    ]);
  });
});

import { beforeEach, describe, expect, it } from "vitest";
import { DiagnosticSeverity, MockTextDocument, Uri, vscodeMock } from "./__mocks__/vscode.js";
import { MapDiagnostics } from "../src/diagnostics.js";

beforeEach(() => vscodeMock.reset());

/** The mock's document stands in for VS Code's, whose Uri the mock's only resembles. */
const asDocument = (document: MockTextDocument) =>
  document as unknown as Parameters<MapDiagnostics["refresh"]>[0];

describe("MapDiagnostics", () => {
  it("puts a finding at its value's lines and columns, also across CRLF line breaks", () => {
    const text = '{\r\n  "title": "T",\r\n  "version": 9\r\n}';
    const document = new MockTextDocument(Uri.file("/a.cm"), text);
    expect(new MapDiagnostics().refresh(asDocument(document))).toEqual({ count: 1, errors: 1 });
    const [collection] = vscodeMock.diagnosticCollections();
    expect(collection!.name).toBe("context-maps");
    const [diagnostic] = collection!.get(document.uri) ?? [];
    expect(diagnostic!.range.start).toEqual({ line: 2, character: 2 });
    expect(diagnostic!.range.end).toEqual({ line: 2, character: 14 });
    expect(diagnostic!.severity).toBe(DiagnosticSeverity.Error);
    expect(diagnostic!.source).toBe("context-maps");
    expect(diagnostic!.code).toBe("version-unknown");
  });
});

describe("MapDiagnostics.atStart", () => {
  it("puts every finding at the start of a file whose bytes are not the text", () => {
    const [diagnostic] = MapDiagnostics.atStart([
      { code: "json-unreadable", severity: "error", line: 2, column: 1, message: "m" },
    ]);
    expect(diagnostic!.range.start).toEqual({ line: 0, character: 0 });
    expect(diagnostic!.severity).toBe(DiagnosticSeverity.Error);
    expect(diagnostic!.code).toBe("json-unreadable");
  });
});

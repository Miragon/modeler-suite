import { beforeEach, describe, expect, it } from "vitest";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { DiagnosticSeverity, vscodeMock } from "./__mocks__/vscode";
import { DiagramDiagnostics } from "../src/diagnostics.js";
import { fakeDocument } from "./fakes";

beforeEach(() => vscodeMock.reset());

/** The fake document stands in for VS Code's, whose Uri the fake's only resembles. */
const asDiagramDocument = (doc: ReturnType<typeof fakeDocument>) =>
  doc as unknown as Parameters<DiagramDiagnostics["refresh"]>[0];

describe("DiagramDiagnostics", () => {
  it("turns every finding into an error of the value-chain source, at the value it is about", () => {
    const text = valueChainNotation.exampleText.replace('"width": 160', '"width": 0');
    const doc = fakeDocument("/a.vc.json", text);
    expect(new DiagramDiagnostics().refresh(asDiagramDocument(doc))).toEqual({
      count: 1,
      errors: 1,
    });

    const line = text.split("\n").findIndex((candidate) => candidate.includes('"width": 0'));
    const character = text.split("\n")[line]!.indexOf("0");
    const [collection] = vscodeMock.diagnosticCollections();
    expect(collection!.name).toBe("value-chain");
    expect(collection!.get(doc.uri)).toEqual([
      expect.objectContaining({
        severity: DiagnosticSeverity.Error,
        source: "value-chain",
        code: "value-outside-limits",
        range: expect.objectContaining({
          start: expect.objectContaining({ line, character }),
          end: expect.objectContaining({ line, character: character + 1 }),
        }),
      }),
    ]);
  });
});

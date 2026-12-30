import { beforeEach, describe, expect, it } from "vitest";
import { documentProblems } from "@miragon/domain-storytelling-schema-model";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";
import { DiagnosticSeverity, vscodeMock } from "./__mocks__/vscode";
import { StoryDiagnostics } from "../src/diagnostics.js";
import { fakeDocument } from "./fakes";

beforeEach(() => vscodeMock.reset());

const EXAMPLE = domainStorytellingNotation.exampleText;

/** The fake document stands in for VS Code's, whose Uri the fake's only resembles. */
const asStoryDocument = (doc: ReturnType<typeof fakeDocument>) =>
  doc as unknown as Parameters<StoryDiagnostics["refresh"]>[0];

/** The diagnostics a refresh of `text` lists in the `domain-story` collection. */
function diagnosticsOf(text: string): { counts: unknown; listed: readonly unknown[] } {
  const doc = fakeDocument("/a.egn", text);
  const counts = new StoryDiagnostics().refresh(asStoryDocument(doc));
  const [collection] = vscodeMock.diagnosticCollections();
  expect(collection!.name).toBe("domain-story");
  return { counts, listed: collection!.get(doc.uri) ?? [] };
}

/**
 * The extension shows the schema model's findings (`documentProblems`, tested there in depth) in
 * the Problems view: these cases pin the mapping onto VS Code's diagnostics.
 */
describe("StoryDiagnostics", () => {
  it("finds nothing in the example, a new story or a blank file", () => {
    for (const text of [EXAMPLE, domainStorytellingNotation.newModelText(""), "", " \n"]) {
      vscodeMock.reset();
      expect(diagnosticsOf(text).counts).toEqual({ count: 0, errors: 0 });
    }
  });

  it("turns a JSON syntax error into an error of the domain-story source, at its line", () => {
    const text = EXAMPLE.replace('"name": "asks for"', '"name" "asks for"');
    const line = text.split("\n").findIndex((candidate) => candidate.includes('"name" "asks for"'));

    expect(diagnosticsOf(text).listed).toEqual([
      expect.objectContaining({
        severity: DiagnosticSeverity.Error,
        source: "domain-story",
        code: "json-unreadable",
        range: expect.objectContaining({ start: expect.objectContaining({ line }) }),
      }),
    ]);
  });

  it("keeps each finding's code, range and message", () => {
    const text = EXAMPLE.replace('"id": "shape_ticket"', '"id": "shape_cashier"');
    const problems = documentProblems(text);
    const { listed } = diagnosticsOf(text);

    expect(problems.length).toBeGreaterThan(0);
    expect(listed).toEqual(
      problems.map(({ code, message, start, end }) =>
        expect.objectContaining({
          code,
          message,
          range: expect.objectContaining({
            start: expect.objectContaining(start),
            end: expect.objectContaining(end),
          }),
        }),
      ),
    );
  });

  it("warns of an activity to an element the file has not, at its target, since the story opens", () => {
    const text = EXAMPLE.replace('"target": "shape_cashier"', '"target": "shape_gone"');
    const line = text.split("\n").findIndex((candidate) => candidate.includes("shape_gone"));

    expect(diagnosticsOf(text)).toEqual({
      counts: { count: 1, errors: 0 },
      listed: [
        expect.objectContaining({
          severity: DiagnosticSeverity.Warning,
          code: "connection-end-not-found",
          range: expect.objectContaining({ start: expect.objectContaining({ line }) }),
        }),
      ],
    });
  });

  it("reports a newer EGN version as a warning, since the story still opens", () => {
    const text = EXAMPLE.replace('"version": "4.0.0"', '"version": "9.0.0"');

    expect(diagnosticsOf(text)).toEqual({
      counts: { count: 1, errors: 0 },
      listed: [
        expect.objectContaining({ severity: DiagnosticSeverity.Warning, code: "version-unknown" }),
      ],
    });
  });
});

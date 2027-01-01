import {
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  documentProblems,
  type DocumentProblemCode,
} from "@miragon/domain-storytelling-schema-model";
import type { StoryDocumentRefusal, StoryDocumentRefusalReason } from "egon-core/document";
import { afterEach, describe, expect, it } from "vitest";
import { MERGE_FIXTURES } from "./support/merge-fixtures.js";
import { mounts } from "./support/mount.js";
import {
  CANONICAL_TEXTS,
  INVALID_TEXTS,
  LEGACY_TEXTS,
  LOSSY_STORIES,
  REFUSED_TEXTS,
  TAKEN_EDGE_TEXTS,
  TEXTS_WITH_UNREAD_VALUES,
} from "./support/stories.js";

/** What a value of the wrong kind is called, by where it stands. */
const CODES_OF_A_FIELD: readonly DocumentProblemCode[] = [
  "document-unreadable",
  "story-unreadable",
  "icon-set-unreadable",
  "title-unreadable",
  "description-unreadable",
  "version-unreadable",
  "scope-unreadable",
  "element-unreadable",
  "id-missing",
  "id-unreadable",
  "type-missing",
  "type-unknown",
  "property-unreadable",
  "position-unreadable",
  "size-unreadable",
  "source-missing",
  "source-unreadable",
  "target-missing",
  "target-unreadable",
  "waypoints-unreadable",
];

/** The codes each reason of egon-core's import maps to: a reason it adds fails the type check. */
const CODES_OF_REASON: Readonly<
  Record<StoryDocumentRefusalReason, readonly DocumentProblemCode[]>
> = {
  "invalid-json": ["json-unreadable", "story-unreadable", "icon-set-unreadable"],
  "unrecognized-format": [
    "document-unreadable",
    "story-missing",
    "story-unreadable",
    "elements-missing",
  ],
  "nested-too-deep": ["value-nesting-outside-limits"],
  "groups-nested-too-deep": ["group-nesting-outside-limits"],
  "not-an-object": CODES_OF_A_FIELD,
  "not-a-string": CODES_OF_A_FIELD,
  "empty-string": ["id-empty", "type-empty", "source-empty", "target-empty"],
  "not-a-boolean": CODES_OF_A_FIELD,
  "not-an-array-of-strings": CODES_OF_A_FIELD,
  "not-a-finite-number": CODES_OF_A_FIELD,
  "not-positive": ["size-unreadable"],
  "position-out-of-range": ["position-outside-limits"],
  "duplicate-element-id": ["id-duplicate"],
  "reserved-element-id": ["id-reserved"],
  "unsupported-element-type": ["type-unknown"],
  "too-few-waypoints": ["waypoints-unreadable"],
};

type Element = Readonly<Record<string, unknown>>;

function exportedElements(text: string): readonly Element[] {
  const { domainStory } = JSON.parse(text) as { domainStory: { businessObjects: Element[] } };
  return domainStory.businessObjects;
}

/** The ids of the connections egon-core's import dropped, from the `warnings` it resolves with. */
function droppedConnections(warnings: readonly string[]): string[] {
  return warnings.flatMap(
    (warning) => /^Dropped the connection (.*): its/.exec(warning)?.[1] ?? [],
  );
}

/** The ids of the elements the findings with one of `codes` are about, each once. */
function elementsWarnedOf(text: string, ...codes: DocumentProblemCode[]): string[] {
  const ids = documentProblems(text)
    .filter((problem) => codes.includes(problem.code))
    .map((problem) => /^The [a-z ]+ \((.+?)\)/.exec(problem.message)![1]!);
  return [...new Set(ids)];
}

/** `documentProblems` reads without a canvas; these tests hold it to what egon-core's import does. */
describe("documentProblems against egon-core's import", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  const errorsOf = (text: string) =>
    documentProblems(text).filter((problem) => problem.severity === "error");

  it("reports the refusal of every text the import refuses, with a code of its reason", async () => {
    const modeler = mounts.modeler();
    const rejected = [
      ...INVALID_TEXTS,
      ...REFUSED_TEXTS,
      ...MERGE_FIXTURES.invalidTexts.filter((text) => text.trim() !== ""),
    ];
    const reasons = new Set<string>();
    for (const text of rejected) {
      const refusal = (await modeler.importText(text).then(
        () => undefined,
        (error: unknown) => error,
      )) as StoryDocumentRefusal | undefined;
      expect(refusal?.name, text).toBe("StoryDocumentRefusal");
      reasons.add(refusal!.reason);
      const errors = errorsOf(text);
      expect(errors, text).toEqual([expect.objectContaining({ message: refusal!.message })]);
      expect(CODES_OF_REASON[refusal!.reason], text).toContain(errors[0]!.code);
    }
    expect([...reasons].sort()).toEqual(Object.keys(CODES_OF_REASON).sort());
  });

  it("finds no error in a text the import takes", async () => {
    const modeler = mounts.modeler();
    const corpus = [
      EMPTY_DOCUMENT,
      EXAMPLE_DOCUMENT,
      ...CANONICAL_TEXTS,
      ...LEGACY_TEXTS,
      ...TAKEN_EDGE_TEXTS,
      MERGE_FIXTURES.base,
      ...MERGE_FIXTURES.disjoint.flatMap(({ external, draft, merged }) => [
        external,
        draft,
        merged,
      ]),
    ];
    for (const text of corpus) {
      await expect(modeler.importText(text), text).resolves.toBeDefined();
      expect(errorsOf(text), text).toEqual([]);
    }
  });

  it("warns of what an import does not keep: each connection, group and number, and no other", async () => {
    const modeler = mounts.modeler();
    let losses = 0;
    for (const { elements, text } of LOSSY_STORIES) {
      const { warnings } = await modeler.importText(text);
      const exported = new Map(
        exportedElements(modeler.exportText()).map((element) => [element["id"], element]),
      );
      const idsWhere = (isLost: (element: Element, kept: Element | undefined) => boolean) =>
        elements.flatMap((element) =>
          isLost(element, exported.get(element["id"])) ? [element["id"] as string] : [],
        );
      const dropped = idsWhere((_, kept) => kept === undefined);
      expect(droppedConnections(warnings ?? []), text).toEqual(dropped);
      expect(elementsWarnedOf(text, "connection-end-not-found"), text).toEqual(dropped);
      const regrouped = idsWhere(
        ({ parent }, kept) => Boolean(parent) && kept !== undefined && kept["parent"] !== parent,
      );
      expect(elementsWarnedOf(text, "group-not-found", "group-nesting-not-allowed"), text).toEqual(
        regrouped,
      );
      const renumbered = idsWhere(
        ({ number }, kept) => Boolean(number) && kept !== undefined && kept["number"] !== number,
      );
      expect(elementsWarnedOf(text, "sequence-number-outside-limits"), text).toEqual(renumbered);
      expect(errorsOf(text), text).toEqual([]);
      losses += dropped.length + regrouped.length + renumbered.length;
    }
    expect(losses).toBeGreaterThan(0);
  });

  it("warns of each value an import reads past, which its export no longer holds", async () => {
    const modeler = mounts.modeler();
    for (const text of TEXTS_WITH_UNREAD_VALUES) {
      await modeler.importText(text);
      expect(modeler.exportText(), text).not.toContain("LOST");
      expect(
        documentProblems(text).filter(({ code }) => code === "value-ignored"),
        text,
      ).toHaveLength(text.split("LOST").length - 1);
    }
  });

  it("warns of nothing in a story egon.io or egon-core wrote", () => {
    const texts = [...CANONICAL_TEXTS, ...LEGACY_TEXTS, MERGE_FIXTURES.base];
    for (const text of texts) expect(documentProblems(text), text).toEqual([]);
  });
});

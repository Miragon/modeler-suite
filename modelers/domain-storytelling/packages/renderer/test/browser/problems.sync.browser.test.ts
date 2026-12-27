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
  REFUSED_TEXTS,
  TAKEN_EDGE_TEXTS,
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
});

import {
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  documentProblems,
} from "@miragon/domain-storytelling-schema-model";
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

/** `documentProblems` reads without egon-core; these tests hold it to what egon-core's import does. */
describe("documentProblems against egon-core's import", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  const errorsOf = (text: string) =>
    documentProblems(text).filter((problem) => problem.severity === "error");

  it("finds an error in every text the import rejects", async () => {
    const modeler = mounts.modeler();
    const rejected = [
      ...INVALID_TEXTS,
      ...REFUSED_TEXTS,
      ...MERGE_FIXTURES.invalidTexts.filter((text) => text.trim() !== ""),
    ];
    for (const text of rejected) {
      await expect(modeler.importText(text), text).rejects.toThrow();
      expect(errorsOf(text), text).not.toEqual([]);
    }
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

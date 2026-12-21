/**
 * An id pattern of a catalog takes linear time on any input. CodeQL (js/polynomial-redos) flagged
 * its split at `<[^>]+>`, which backtracks quadratically on a run of `<` without a `>`. It changed
 * after the copy from designIQ 88f47b9: a fix beyond "moved as measured"
 * (modelers/board/CLAUDE.md, reason 5), and this is its test.
 */
import { expect, test } from "vitest";

import {
  type AddressSpace,
  DRY_RUN_IDS,
  EngineRefusal,
  type Named,
  resolve,
} from "../src/index.js";

/** an empty space whose new ids have the shapes `newIds` */
const emptySpace = (newIds: readonly string[]): AddressSpace<Named> => ({
  byId: () => undefined,
  all: () => [],
  aliases: new Map(),
  what: "context",
  newIds,
});

/** the refusal `resolve` throws for `ref` in `space` */
function refusalOf(ref: string, space: AddressSpace<Named>): EngineRefusal {
  try {
    resolve(ref, { op: 1, verb: "remove" }, space);
  } catch (error) {
    if (error instanceof EngineRefusal) return error;
    throw error;
  }
  throw new Error(`resolve found ${ref}`);
}

test("a reference of a new id's shape still gets the dry-run note, and one of no shape none", () => {
  expect(refusalOf("ctx_billing", emptySpace(["ctx_<slug>"])).message).toContain(DRY_RUN_IDS);
  expect(refusalOf("rel_a_b", emptySpace(["ctx_<slug>", "rel_<up>_<down>"])).message).toContain(
    DRY_RUN_IDS,
  );
  expect(refusalOf("billing", emptySpace(["ctx_<slug>"])).message).not.toContain(DRY_RUN_IDS);
});

test("an id pattern of 30,000 `<` and no `>` is read in linear time", () => {
  // measured on Linux: `<[^>]+>` split it in 264 ms (759 ms at 50,000, quadratic), `<[^<>]+>` in
  // under one; 30,000 since V8 runs no regular expression much longer than the one it builds
  const start = performance.now();
  expect(refusalOf("ctx_billing", emptySpace(["<".repeat(30_000)])).message).not.toContain(
    DRY_RUN_IDS,
  );
  expect(performance.now() - start).toBeLessThan(100);
});

import { expect, test } from "vitest";
import { TAPE_COLORS, contrastRatio } from "@miragon/business-model-canvas-schema-model";
import { COLORS } from "../src/draw/index.js";

/** The grey of the blocks the stickies sit in. */
const ground = COLORS.surround;
/** Every sticky is white paper (guide §10.1); its colour is the tape. */
const paper = COLORS.plot;

test.each(TAPE_COLORS)("$name holds 3:1 on the paper and the ground", ({ tape }) => {
  expect(contrastRatio(tape, paper)).toBeGreaterThanOrEqual(3);
  expect(contrastRatio(tape, ground)).toBeGreaterThanOrEqual(3);
});

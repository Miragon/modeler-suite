import { describe, expect, it } from "vitest";
import {
  ALL_PATTERN_SPECS,
  ALL_SUBDOMAIN_SPECS,
  MARK_COLORS,
} from "@miragon/context-maps-schema-model";
import { ContextColours } from "../src/draw/index.js";
import { RelationshipColours } from "../src/draw/relationshipColours.js";
import { INK, PAPER } from "../src/draw/styles.js";
import vendoredTokens from "../src/theme/cd-tokens.generated.json";
import { MIRAGON } from "../src/theme/index.js";
import { NON_TEXT_CONTRAST, TEXT_CONTRAST, pairBelow } from "./support/contrast.js";

/**
 * Guide §10.6 measures a line against the resting surface: on the canvas the ground. The palette's
 * and the legend's glass is lighter than the ground, so the same bound covers their previews.
 */
const CANVAS_GROUND = vendoredTokens.hell["--cd-ui-grund"];
const DIRECTIONS = ["U", "D", "S", "C"];
const SYMMETRIC_PATTERNS = ALL_PATTERN_SPECS.filter((spec) => spec.symmetric);

/** Every context the notation colours on its own: the three subdomain types and none. */
const DEFAULT_CONTEXTS = [
  ...ALL_SUBDOMAIN_SPECS.map((spec) => ({
    name: spec.label,
    context: { subdomainType: spec.type },
  })),
  { name: "unclassified", context: {} },
];

function failures(pairs: Array<string | undefined>): string[] {
  return pairs.filter((pair): pair is string => pair !== undefined);
}

describe("notation contrast: every text reaches 4.5:1, no exception (guide §3.6, §10.6)", () => {
  it("every marker's text on its chip", () => {
    const pairs = Object.keys(MARK_COLORS).map((token) =>
      pairBelow(
        `${token} text`,
        new RelationshipColours(token).markText(),
        new RelationshipColours(token).markFill(),
        TEXT_CONTRAST,
      ),
    );
    expect(failures(pairs)).toEqual([]);
  });

  it("picks schwarz for PL and CF, weiss for OHS, ACL and the direction colours", () => {
    const textColours = Object.fromEntries(
      Object.keys(MARK_COLORS).map((token) => [token, new RelationshipColours(token).markText()]),
    );
    expect(textColours).toEqual({
      OHS: MIRAGON.weiss,
      PL: INK,
      ACL: MIRAGON.weiss,
      CF: INK,
      U: MIRAGON.weiss,
      D: MIRAGON.weiss,
      S: MIRAGON.weiss,
      C: MIRAGON.weiss,
    });
  });

  it("the direction letters on their paper halo", () => {
    const pairs = DIRECTIONS.map((direction) =>
      pairBelow(
        `${direction} letter`,
        new RelationshipColours(direction).directionLetter(),
        PAPER,
        TEXT_CONTRAST,
      ),
    );
    expect(failures(pairs)).toEqual([]);
  });

  it("the symmetric patterns' chips, in schwarz on paper", () => {
    const pairs = SYMMETRIC_PATTERNS.map((spec) => {
      const chip = RelationshipColours.patternChip(spec);
      expect(chip.text, spec.label).toBe(INK);
      return pairBelow(`${spec.label} chip text`, chip.text, chip.fill, TEXT_CONTRAST);
    });
    expect(failures(pairs)).toEqual([]);
  });
});

describe("notation contrast: every structural line reaches 3:1 on the canvas ground", () => {
  it("box outlines, relationship lines and the symmetric chips' borders", () => {
    const lines: Array<readonly [string, string]> = [
      ...DEFAULT_CONTEXTS.map(
        ({ name, context }) => [`${name} outline`, ContextColours.of(context).stroke()] as const,
      ),
      ...ALL_PATTERN_SPECS.map((spec) => [`${spec.label} line`, spec.stroke] as const),
      ...SYMMETRIC_PATTERNS.map(
        (spec) =>
          [`${spec.label} chip border`, RelationshipColours.patternChip(spec).border] as const,
      ),
    ];
    const pairs = lines.map(([name, stroke]) =>
      pairBelow(name, stroke, CANVAS_GROUND, NON_TEXT_CONTRAST),
    );
    expect(failures(pairs)).toEqual([]);
  });

  it("keeps the pattern's colour on the symmetric chips' borders", () => {
    for (const spec of SYMMETRIC_PATTERNS) {
      expect(RelationshipColours.patternChip(spec).border, spec.label).toBe(spec.stroke);
    }
  });
});

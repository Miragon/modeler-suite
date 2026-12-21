/**
 * What a peer announces about itself is untrusted input (src/canvas/presence-format.ts): the
 * colour lands in inline styles, the name on the canvas of everyone who has the board open.
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { FALLBACK_PRESENCE_COLOR, PresenceFormat } from "../src/canvas/index.js";
import { fest } from "../src/theme/cd-tokens.generated.json";

describe("the colour of a peer", () => {
  it.each(["#abc", "#abcd", "#a1b2c3", "#A1B2C3", "#a1b2c3d4", "#335DE5"])(
    "is the peer's own where it is a hex colour: %s",
    (colour) => {
      expect(new PresenceFormat({ color: colour }).color()).toBe(colour);
    },
  );

  it.each([
    ["a colour name", "red"],
    ["a function", "rgb(51, 93, 229)"],
    ["a variable", "var(--cd-blau)"],
    ["a hex colour with a declaration behind it", "#abc; background: url(//example.org/x)"],
    ["a hex colour and a line break", "#abc\n"],
    ["a hex colour after a blank", " #abc"],
    ["two digits", "#ab"],
    ["five digits", "#abcde"],
    ["seven digits", "#abcdef0"],
    ["nine digits", "#abcdef012"],
    ["a letter that is no hex digit", "#abcdeg"],
    ["digits without the hash", "abcdef"],
    ["an empty text", ""],
    ["no text at all", undefined],
    ["null", null],
    ["a number", 0x335de5],
    ["a list", ["#abc"]],
  ])("is the fallback for %s", (_what, colour) => {
    expect(new PresenceFormat({ color: colour }).color()).toBe(FALLBACK_PRESENCE_COLOR);
  });

  it("falls back to the design system's quiet text colour, which is a hex colour itself", () => {
    expect(FALLBACK_PRESENCE_COLOR).toBe(fest["--cd-text-leise"]);
    expect(FALLBACK_PRESENCE_COLOR).toMatch(/^#[0-9A-Fa-f]{6}$/);
    expect(new PresenceFormat({ color: FALLBACK_PRESENCE_COLOR }).color()).toBe(
      FALLBACK_PRESENCE_COLOR,
    );
  });
});

describe("the name of a peer", () => {
  it("is shown as it is where nothing in it can break out of a text", () => {
    expect(new PresenceFormat({ name: "Ada Lovelace" }).label()).toBe("Ada Lovelace");
    expect(new PresenceFormat({ name: "Zoë Müller-Strauß" }).label()).toBe("Zoë Müller-Strauß");
  });

  it("loses control characters, double quotes and backslashes", () => {
    expect(new PresenceFormat({ name: 'Ada "the\\Countess" Lovelace' }).label()).toBe(
      "Ada theCountess Lovelace",
    );
    expect(new PresenceFormat({ name: "Ada\u0000\u0007\u001b\u001f\u007f Lovelace" }).label()).toBe(
      "Ada Lovelace",
    );
    expect(new PresenceFormat({ name: "Ada\nLove\tlace\r" }).label()).toBe("AdaLovelace");
    expect(new PresenceFormat({ name: '"}; content: "x' }).label()).toBe("}; content: x");
  });

  it("loses the blanks around it, also those a removed character leaves", () => {
    expect(new PresenceFormat({ name: "  Ada  " }).label()).toBe("Ada");
    expect(new PresenceFormat({ name: '" Ada "' }).label()).toBe("Ada");
  });

  it("has 24 characters at most", () => {
    const alphabet = "abcdefghijklmnopqrstuvwxyz";
    expect(new PresenceFormat({ name: alphabet }).label()).toBe("abcdefghijklmnopqrstuvwx");
    expect(new PresenceFormat({ name: alphabet.slice(0, 24) }).label()).toBe(alphabet.slice(0, 24));
    // the limit holds for what is left, not for what came in
    expect(new PresenceFormat({ name: `${'"'.repeat(30)}${alphabet}` }).label()).toBe(
      "abcdefghijklmnopqrstuvwx",
    );
  });

  it.each([
    ["an empty text", ""],
    ["blanks only", "   "],
    ["nothing but what is removed", '"\\\u0000\u001f"'],
    ["no text at all", undefined],
    ["null", null],
    ["a number", 42],
    ["an object", { name: "Ada" }],
  ])('is "?" for %s', (_what, name) => {
    expect(new PresenceFormat({ name: name }).label()).toBe("?");
  });
});

describe("the source of the two functions", () => {
  const source = readFileSync(
    fileURLToPath(new URL("../src/canvas/presence-format.ts", import.meta.url)),
    "utf8",
  );
  const comments = (source.match(/\/\*[\s\S]*?\*\/|\/\/.*$/gm) ?? []).join("\n");

  it("opens with the comment it had where it came from: whose input this is", () => {
    const head = /^\/\*\*\n(?: \*.*\n)+ \*\/\n/.exec(source)?.[0] ?? "";
    expect(head).toContain("awareness states arrive from REMOTE peers");
    expect(head).toContain("UNTRUSTED input");
  });

  it("is commented in the suite's spelling and without an em dash", () => {
    expect(comments).toContain("hex colours only");
    expect(comments).not.toMatch(/\bcolors?\b/);
    expect(source).not.toContain("\u2014");
  });
});

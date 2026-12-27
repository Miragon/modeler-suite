import { describe, expect, it } from "vitest";
import { PrerenderedStart } from "./prerendered-start-case.js";

const card = {
  box: { left: 440, top: 300, width: 400, height: 300 },
  texts: ["Wardley Maps Modeler", "See where your strategy should move.", "New diagram"],
};

describe("PrerenderedStart.problems", () => {
  it("finds nothing when the static card reads and stands as the shell's", () => {
    expect(new PrerenderedStart({ served: card, shown: card }).problems()).toEqual([]);
    const within = { ...card, box: { ...card.box, top: 300.8 } };
    expect(new PrerenderedStart({ served: within, shown: card }).problems()).toEqual([]);
  });

  it("names a served page without a static card, and a missing shell card", () => {
    expect(new PrerenderedStart({ served: null, shown: card }).problems()[0]).toMatch(
      /^the served page has no static start screen/,
    );
    expect(new PrerenderedStart({ served: card, shown: null }).problems()).toEqual([
      "no start screen card after show.emptyState",
    ]);
  });

  it("names another text and a box that moves", () => {
    const moved = {
      texts: ["Wardley Maps Modeler", "Start a new diagram.", "New diagram"],
      box: { ...card.box, height: 324, top: 288 },
    };
    expect(new PrerenderedStart({ served: moved, shown: card }).problems()).toEqual([
      `the static card reads "Wardley Maps Modeler | Start a new diagram. | New diagram", the shell's "Wardley Maps Modeler | See where your strategy should move. | New diagram"`,
      "the static card's top is 288px, the shell's 300px: the card moves when the shell mounts",
      "the static card's height is 324px, the shell's 300px: the card moves when the shell mounts",
    ]);
  });
});

import { describe, expect, it } from "vitest";
import {
  c4ReferenceOf,
  isBoundaryShape,
  isElementShape,
  isRelationshipConnection,
} from "../src/model/index.js";

describe("the reference a canvas element carries", () => {
  const element = { id: "shop", c4: { role: "element", id: "shop" } };
  const boundary = { id: "boundary:shop", c4: { role: "boundary", id: "shop" } };
  const relationship = {
    id: "rel:a->b",
    c4: { role: "relationship", key: "a->b", implied: false },
  };
  const preview = { id: "preview:1", c4: { role: "preview", kind: "person" } };

  it("tells the notation's roles apart", () => {
    expect([element, boundary, relationship, preview].map(isElementShape)).toEqual([
      true,
      false,
      false,
      false,
    ]);
    expect([element, boundary, relationship, preview].map(isBoundaryShape)).toEqual([
      false,
      true,
      false,
      false,
    ]);
    expect([element, boundary, relationship, preview].map(isRelationshipConnection)).toEqual([
      false,
      false,
      true,
      false,
    ]);
    expect(c4ReferenceOf(preview)).toEqual({ role: "preview", kind: "person" });
  });

  it("finds none on diagram-js's own elements and on other values", () => {
    for (const value of [
      { id: "c4:root" },
      { id: "label", c4: { role: "label" } },
      { c4: null },
      null,
      "shop",
    ]) {
      expect(c4ReferenceOf(value)).toBeUndefined();
    }
  });
});

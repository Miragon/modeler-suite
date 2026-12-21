import { describe, expect, it } from "vitest";
import { RelationshipLevelNotice } from "../src/modeling/levelNotice.js";
import { withLines } from "./support/exampleWithLines.js";

describe("the notice after drawing a relationship on a system with containers", () => {
  it("names the ends and the view that won't show it, from the system", () => {
    const workspace = withLines('        bookshop -> crm "Syncs customers with"\n');
    expect(new RelationshipLevelNotice(workspace).of("SystemLandscape", ["bookshop->crm"])).toBe(
      "Bookshop → CRM connects the systems themselves, so Bookshop's container view won't show it. Draw it from a container, or use Move to a container…",
    );
  });

  it("says to draw it to a container when the system is the destination", () => {
    const workspace = withLines('        customer -> bookshop "Asks"\n');
    expect(
      new RelationshipLevelNotice(workspace).of("SystemContext-bookshop", ["customer->bookshop"]),
    ).toBe(
      "Customer → Bookshop connects to Bookshop itself, so Bookshop's container view won't show it. Draw it to a container, or use Move to a container…",
    );
  });

  it("says nothing for systems without containers, in a container view, or for nothing new", () => {
    const workspace = withLines(
      '        crm -> mail "Sends with"\n',
      '        bookshop -> crm "Syncs customers with"\n',
    );
    expect(
      new RelationshipLevelNotice(workspace).of("SystemLandscape", ["crm->mail"]),
    ).toBeUndefined();
    expect(
      new RelationshipLevelNotice(workspace).of("Containers-bookshop", ["bookshop->crm"]),
    ).toBeUndefined();
    expect(new RelationshipLevelNotice(workspace).of("SystemLandscape", [])).toBeUndefined();
  });
});

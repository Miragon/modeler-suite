import { readFileSync } from "node:fs";
import { parseWorkspace } from "@miragon/c4-dsl";
import { C4Workspace, type ElementId } from "@miragon/c4-schema-model";
import { describe, expect, it } from "vitest";
import { ModelDeletion } from "../src/navigation/index.js";

/** "Delete from model…" on the example both apps ship (SPEC 5.4). */
const EXAMPLE = readFileSync(new URL("../../../example/bookshop.c4", import.meta.url), "utf8");

function deletion(ids: readonly ElementId[], relationships: readonly string[] = []) {
  const { workspace } = parseWorkspace(EXAMPLE);
  const model = C4Workspace.of(workspace);
  return new ModelDeletion({
    workspace,
    catalog: model.catalog(),
    members: (view) => model.members(view),
    ids,
    relationships,
    currentView: "SystemLandscape",
  });
}

describe("ModelDeletion: what Delete from model takes along and how it asks", () => {
  it("names a system with its containers, the other views it is in and its instances", () => {
    const bookshop = deletion(["bookshop"]);

    expect(bookshop.reachesBeyondSelection()).toBe(true);
    expect(bookshop.question().title).toBe("Delete Bookshop?");
    expect(bookshop.question().message).toMatch(
      /^It has 3 containers and 3 components, appears in/,
    );
  });

  it("asks before a relationship another view shows, and counts several items", () => {
    expect(deletion([], ["mail->customer"]).question()).toEqual({
      title: "Delete this relationship?",
      message: "It appears in 2 other views. Everything goes from the model and from every view.",
    });
    expect(deletion(["customer", "mail"]).question().title).toBe("Delete 2 items?");
  });
});

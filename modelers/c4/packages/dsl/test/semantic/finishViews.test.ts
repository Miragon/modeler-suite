import { describe, expect, it } from "vitest";
import { diagnostics, dsl, parse } from "./support/parse.js";

describe("a views block above the model", () => {
  it("keeps a view whose `*` or expression Structurizr runs before any element exists read-only", () => {
    const text = dsl`
      workspace {
          views {
              systemLandscape "All" {
                  include *
              }
              systemLandscape "People" {
                  include element.type==Person
              }
          }
          model {
              user = person "User"
              shop = softwareSystem "Shop"
          }
      }
    `;
    const { workspace } = parse(text);
    expect(workspace.views.map((view) => [view.key, view.editable, view.readOnlyReason])).toEqual([
      ["All", false, "expression"],
      ["People", false, "expression"],
    ]);
    expect(diagnostics(text, "unsupported-expression").map((item) => item.severity)).toEqual([
      "warning",
      "warning",
    ]);
  });
});

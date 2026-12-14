import { describe, expect, it } from "vitest";
import { ConfluenceClient } from "../src/confluence/index.js";
import type { ConfluenceNotation } from "../src/core/index.js";
import { PageExport } from "../src/server/index.js";

/** Confluence as the app sees it: a model in space 1, a page in space 1, a blog post in space 2. */
const confluence = new ConfluenceClient(async (path) => {
  const answers: Record<string, unknown> = {
    "/wiki/api/v2/custom-content/7?body-format=raw": {
      id: "7",
      type: "forge:app:env:board",
      status: "current",
      title: "Checkout",
      spaceId: "1",
      version: { number: 3 },
      body: { raw: { value: "text" } },
    },
    "/wiki/api/v2/pages/10": { spaceId: "1" },
    "/wiki/api/v2/blogposts/20": { spaceId: "2" },
  };
  const answer = answers[path];
  const text = answer === undefined ? "not found" : JSON.stringify(answer);
  const status = answer === undefined ? 404 : 200;
  return {
    ok: status === 200,
    status,
    text: async () => text,
    arrayBuffer: async () => new ArrayBuffer(0),
  };
});

const notation = {
  moduleKey: "board",
  name: "Board",
  outline: () => ({ sections: [] }),
} as unknown as ConfluenceNotation;

const exported = async (modelId: string, pageId: string | undefined) =>
  JSON.stringify((await new PageExport(confluence, [notation]).adf({ modelId, pageId })).toJSON());

describe("PageExport", () => {
  it("exports a model of the page's own space", async () => {
    expect(await exported("7", "10")).toContain("Board: Checkout");
  });

  it("shows no model of another space, which whoever exports the page may not read", async () => {
    const document = await exported("7", "20");
    expect(document).not.toContain("Checkout");
    expect(document).toContain("This model belongs to another space.");
  });

  it("shows no model when the export does not name the page", async () => {
    expect(await exported("7", undefined)).not.toContain("Checkout");
  });
});

import { describe, expect, it } from "vitest";
import { ConfluenceClient } from "../src/confluence/index.js";
import { ContentType, type ConfluenceNotation } from "../src/core/index.js";
import { PageExport } from "../src/server/index.js";

const content = (id: string, type: string, title: string) => ({
  id,
  type,
  status: "current",
  title,
  spaceId: "1",
  version: { number: 3 },
});

const asked: string[] = [];

/**
 * Confluence as the app sees it: a model in space 1, another app's custom content in space 1, a
 * page in space 1, a blog post in space 2.
 */
const confluence = new ConfluenceClient(async (path) => {
  asked.push(path);
  const answers: Record<string, unknown> = {
    "/wiki/api/v2/custom-content/7": content("7", "forge:app:env:board", "Checkout"),
    "/wiki/api/v2/custom-content/7?body-format=raw": {
      ...content("7", "forge:app:env:board", "Checkout"),
      body: { raw: { value: "text" } },
    },
    "/wiki/api/v2/custom-content/8": content("8", "forge:other-app:env:board", "Foreign"),
    "/wiki/api/v2/custom-content/8?body-format=raw": {
      ...content("8", "forge:other-app:env:board", "Foreign"),
      body: { raw: { value: "another app's text" } },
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

const platform = {
  contentTypeOf: (each: ConfluenceNotation) => new ContentType("app", "env", each.moduleKey),
};

const exported = async (modelId: string, pageId: string | undefined) => {
  const pageExport = new PageExport(confluence, [notation], platform);
  return JSON.stringify((await pageExport.adf({ modelId, pageId })).toJSON());
};

describe("PageExport", () => {
  it("exports a model of the page's own space", async () => {
    expect(await exported("7", "10")).toContain("Board: Checkout");
  });

  it("shows no model of another space, which whoever exports the page may not read", async () => {
    const document = await exported("7", "20");
    expect(document).not.toContain("Checkout");
    expect(document).toContain("This model belongs to another space.");
  });

  it("refuses another app's custom content before reading its text", async () => {
    asked.length = 0;
    const document = await exported("8", "10");
    expect(document).not.toContain("Foreign");
    expect(document).toContain("This content is not one of this app's models.");
    expect(asked.filter((path) => path.startsWith("/wiki/api/v2/custom-content/8"))).toEqual([
      "/wiki/api/v2/custom-content/8",
    ]);
  });

  it("shows no model when the export does not name the page", async () => {
    expect(await exported("7", undefined)).not.toContain("Checkout");
  });
});

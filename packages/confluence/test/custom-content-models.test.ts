import { describe, expect, it } from "vitest";
import { ConfluenceClient, CustomContentModels } from "../src/confluence/index.js";
import { ContentType } from "../src/core/index.js";

const content = (id: number) => ({
  id: String(id),
  type: "forge:app:env:event-storming-board",
  status: "current",
  title: `Model ${id}`,
  spaceId: "1",
  version: { number: 1 },
});

describe("CustomContentModels", () => {
  it("lists every model, following Confluence's pages past the first hundred", async () => {
    const asked: string[] = [];
    const client = new ConfluenceClient(async (path) => {
      asked.push(path);
      const second = path.includes("cursor=");
      const page = second
        ? { results: [content(101)] }
        : {
            results: Array.from({ length: 100 }, (_, index) => content(index + 1)),
            _links: { next: "/wiki/api/v2/custom-content?type=t&cursor=abc" },
          };
      const text = JSON.stringify(page);
      return {
        ok: true,
        status: 200,
        text: async () => text,
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    });
    const models = new CustomContentModels(
      client,
      new ContentType("app", "env", "event-storming-board"),
    );
    const listed = await models.list("1");
    expect(listed).toHaveLength(101);
    expect(listed.at(-1)?.title).toBe("Model 101");
    expect(asked[1]).toBe("/wiki/api/v2/custom-content?type=t&cursor=abc");
  });

  it("finds the model of a space by its title, case ignored, and none for a title it lacks", async () => {
    const asked: string[] = [];
    const client = new ConfluenceClient(async (path) => {
      asked.push(path);
      const text = JSON.stringify({
        results: [content(1), { ...content(2), title: "Tea Shop" }],
      });
      return {
        ok: true,
        status: 200,
        text: async () => text,
        arrayBuffer: async () => new ArrayBuffer(0),
      };
    });
    const models = new CustomContentModels(client, new ContentType("app", "env", "wardley-map"));
    expect((await models.titled("7", "tea shop"))?.id.value).toBe("2");
    expect(await models.titled("7", "Kettle")).toBeUndefined();
    expect(asked[0]).toContain("space-id=7");
  });
});

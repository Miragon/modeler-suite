import { describe, expect, it, vi } from "vitest";
import { ConfluenceClient } from "../src/confluence/index.js";
import { ContentType, ModelOutline, type ConfluenceNotation } from "../src/core/index.js";
import { ModelTools } from "../src/server/index.js";

const content = (id: string, type: string, title: string) => ({
  id,
  type,
  status: "current",
  title,
  spaceId: "1",
  version: { number: 3 },
});

/** Confluence as the user sees it: a board of this app and custom content of another app. */
function confluence() {
  const asked: string[] = [];
  const client = new ConfluenceClient(async (path, init) => {
    asked.push(`${init?.method ?? "GET"} ${path}`);
    const answers: Record<string, unknown> = {
      "/wiki/api/v2/custom-content/7": content("7", "forge:app:env:board", "Checkout"),
      "/wiki/api/v2/custom-content/7?body-format=raw": {
        ...content("7", "forge:app:env:board", "Checkout"),
        body: { raw: { value: "board text" } },
      },
      "/wiki/api/v2/custom-content/8": content("8", "forge:other-app:env:board", "Foreign"),
      "/wiki/api/v2/custom-content/8?body-format=raw": {
        ...content("8", "forge:other-app:env:board", "Foreign"),
        body: { raw: { value: "another app's text" } },
      },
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
  return { client, asked };
}

const notation = {
  moduleKey: "board",
  name: "Board",
  fileSuffix: ".board",
  findings: () => [],
  outline: () => new ModelOutline([]),
} as unknown as ConfluenceNotation;

const tools = (client: ConfluenceClient) =>
  new ModelTools({
    client,
    notations: [notation],
    platform: {
      contentTypeOf: (each) => new ContentType("app", "env", each.moduleKey),
      announce: vi.fn(),
    },
  });

const refusal = "8 is not one of this app's models";

describe("ModelTools", () => {
  it("gets a model of this app as text", async () => {
    const { client } = confluence();
    const answer = await tools(client).get("7");
    expect(answer).toContain("# Checkout (Board 7, version 3)");
    expect(answer).toContain("board text");
  });

  it("refuses to get another app's custom content before reading its text", async () => {
    const { client, asked } = confluence();
    const answer = await tools(client).get("8");
    expect(answer).toContain(refusal);
    expect(answer).not.toContain("another app's text");
    expect(asked).toEqual(["GET /wiki/api/v2/custom-content/8"]);
  });

  it("refuses to save over another app's custom content", async () => {
    const { client, asked } = confluence();
    expect(await tools(client).save("8", "agent text", 3)).toContain(refusal);
    expect(asked).toEqual(["GET /wiki/api/v2/custom-content/8"]);
  });
});

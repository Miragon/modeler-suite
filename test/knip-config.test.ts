import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import config from "../knip.js";

/** C9 of docs/architecture/rules.md: knip looks at every workspace npm links. */

const ROOT = new URL("..", import.meta.url);
const { workspaces, scripts } = JSON.parse(readFileSync(new URL("package.json", ROOT), "utf8")) as {
  workspaces: string[];
  scripts: Record<string, string>;
};

describe("knip's config", () => {
  it("has an entry for the root and every kind of workspace the root package.json names", () => {
    expect(Object.keys(config.workspaces)).toEqual(expect.arrayContaining([".", ...workspaces]));
  });

  it("runs in lint:shared, so CI's shared job runs it on every change", () => {
    expect(scripts["lint:shared"]).toContain("npm run knip");
  });
});

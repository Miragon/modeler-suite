import { describe, expect, it } from "vitest";
import { ContentType } from "../src/core/index.js";

describe("ContentType", () => {
  it("writes a content type as Confluence names it", () => {
    const type = new ContentType("app-1", "env-1", "event-storming-board");
    expect(String(type)).toBe("forge:app-1:env-1:event-storming-board");
  });

  it("matches only its own app, environment and module key, not another app's", () => {
    const type = new ContentType("app-1", "env-1", "event-storming-board");
    expect(type.matches("forge:app-1:env-1:event-storming-board")).toBe(true);
    expect(type.matches("forge:other-app:env-1:event-storming-board")).toBe(false);
    expect(type.matches("forge:app-1:env-2:event-storming-board")).toBe(false);
    expect(type.matches("forge:app-1:env-1:wardley-map")).toBe(false);
    expect(type.matches("page")).toBe(false);
  });
});

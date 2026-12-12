import { describe, expect, it } from "vitest";
import { ContentType, ModelId, ModelVersion } from "../src/core/index.js";

describe("the core's value objects", () => {
  it("refuses an id with a space or a slash, which no Confluence content id has", () => {
    expect(ModelId.of("360469").value).toBe("360469");
    expect(() => ModelId.of("a b")).toThrow();
    expect(() => ModelId.of("../x")).toThrow();
  });

  it("counts versions from none upwards and refuses anything else", () => {
    expect(ModelVersion.of(0)).toBe(ModelVersion.none);
    expect(ModelVersion.of(2).next().equals(ModelVersion.of(3))).toBe(true);
    expect(ModelVersion.of(3).isNewerThan(ModelVersion.of(2))).toBe(true);
    expect(() => ModelVersion.of(-1)).toThrow();
    expect(() => ModelVersion.of(1.5)).toThrow();
  });

  it("writes a content type as Confluence names it and reads the module key back", () => {
    const type = new ContentType("app-1", "env-1", "event-storming-board");
    expect(String(type)).toBe("forge:app-1:env-1:event-storming-board");
    expect(ContentType.moduleKeyOf(String(type))).toBe("event-storming-board");
    expect(ContentType.moduleKeyOf("page")).toBeUndefined();
  });
});

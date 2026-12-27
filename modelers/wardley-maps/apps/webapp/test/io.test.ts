import { describe, expect, it } from "vitest";
import { createEmptyMap, serializeMap } from "@miragon/wardley-schema-model";
import { MapFileReader } from "../src/io.js";
import { MapFileError } from "../src/map-file.js";

const DSL = "title Tea\ncomponent Kettle [0.4, 0.4]";

describe("readMapFile", () => {
  it("reads OWM text and a validated JSON map before anything is imported", async () => {
    expect(await new MapFileReader(new File([DSL], "map.wmap")).read()).toEqual({
      kind: "dsl",
      text: DSL,
    });
    const json = await new MapFileReader(
      new File([serializeMap(createEmptyMap("Tea"))], "map.json"),
    ).read();
    expect(json.kind === "json" ? json.map.config.title : undefined).toBe("Tea");
  });

  it("reads DSL saved with a .json extension as DSL", async () => {
    expect(await new MapFileReader(new File([DSL], "map.json")).read()).toEqual({
      kind: "dsl",
      text: DSL,
    });
  });

  it("reads JSON saved with a .wmap extension as JSON", async () => {
    const read = await new MapFileReader(
      new File([serializeMap(createEmptyMap("Tea"))], "map.wmap"),
    ).read();
    expect(read.kind).toBe("json");
  });

  it("explains that pictures hold no map source", async () => {
    await expect(new MapFileReader(new File(["<svg/>"], "map.svg")).read()).rejects.toBeInstanceOf(
      MapFileError,
    );
  });

  it("refuses text that holds no map at all instead of clearing the canvas", async () => {
    const notes = new File(["Shopping list\nmilk, eggs"], "notes.txt");
    await expect(new MapFileReader(notes).read()).rejects.toThrow(/Could not open “notes.txt”/);
  });

  it("passes JSON syntax errors on for the caller to log", async () => {
    await expect(
      new MapFileReader(new File(["{ broken"], "map.json")).read(),
    ).rejects.toBeInstanceOf(SyntaxError);
  });

  it("refuses a JSON file that is no map, so the open map stays", async () => {
    await expect(
      new MapFileReader(new File(['{ "elements": 1 }'], "map.json")).read(),
    ).rejects.toThrow();
  });
});

describe("sniffMapFormat", () => {
  it.each([
    ["map.json", "title X\ncomponent A [0.5, 0.5]", "dsl"],
    ["map.wmap", '  {"config": {}}', "json"],
    ["map.owm", "title X", "dsl"],
    ["export.png", "", "image"],
    ["export.SVG", "", "image"],
    ["picture.wmap", '<?xml version="1.0"?><svg/>', "image"],
    ["picture", "\u0089PNG\r\n", "image"],
  ])("%s with %j reads as %s", (name, text, format) => {
    expect(MapFileReader.sniffMapFormat(name, text)).toBe(format);
  });
});

describe("importErrorMessage", () => {
  it("keeps messages written for users", () => {
    expect(
      MapFileReader.importErrorMessage(new MapFileError("Pictures don’t contain the map source.")),
    ).toBe("Pictures don’t contain the map source.");
  });

  it("never shows raw JSON or schema errors", () => {
    const zodLike = Object.assign(new Error('[{"code":"invalid_type","path":["config"]}]'), {
      issues: [{ code: "invalid_type" }],
    });
    for (const error of [new SyntaxError("Unexpected token } in JSON"), zodLike]) {
      const message = MapFileReader.importErrorMessage(error, "map.json");
      expect(message).toBe(
        "Could not open “map.json”. Check that it contains a Wardley map (.wmap, .owm or .json).",
      );
      expect(message).not.toMatch(/token|invalid_type|\[/);
    }
  });
});

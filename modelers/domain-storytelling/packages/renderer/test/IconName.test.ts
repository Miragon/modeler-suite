import { describe, expect, it } from "vitest";
import { IconName } from "../src/story-icons/IconName.js";

const free = () => undefined;

describe("IconName", () => {
  it.each([
    ["Loading bay", "Loading-bay"],
    ["  Loading \t bay ", "Loading-bay"],
    ["Bay (north): 1/2", "Bay-north-12"],
    ["Größe", "Größe"],
  ])("spells %j as egon.io does", (typed, name) => {
    expect(new IconName(typed).text).toBe(name);
  });

  it.each([
    ["Loading bay.svg", "Loading-bay"],
    ["logo.min.SVG", "logo.min"],
    ["logo", "logo"],
  ])("takes a name from the file %j", (fileName, name) => {
    expect(IconName.ofFile(fileName).text).toBe(name);
  });

  it("refuses no name, a number alone and a name that is taken", () => {
    expect(new IconName(" ? ").problem(free)).toBe("Give the icon a name.");
    expect(new IconName("12").problem(free)).toMatch(/a letter/);
    expect(new IconName("person").problem(() => "Person")).toBe(
      "The story already has an icon “Person”. Choose another name.",
    );
    expect(new IconName("Bay 12").problem(free)).toBeUndefined();
  });
});

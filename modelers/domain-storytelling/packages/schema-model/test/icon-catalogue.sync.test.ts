import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { describe, expect, it } from "vitest";
import { ACTOR_ICONS } from "../src/icons/actor-icons.js";
import { ICON_CATALOGUE } from "../src/icons/icon-catalogue.js";
import { STARTER_ACTORS, STARTER_WORK_OBJECTS } from "../src/icons/starter-icons.js";
import { WORK_OBJECT_ICONS } from "../src/icons/work-object-icons.js";
import { STARTER_ICON_SET } from "../src/index.js";

const materialIcons = createRequire(import.meta.url).resolve(
  "@material-design-icons/svg/package.json",
);
const SOURCES = [...STARTER_ACTORS, ...ACTOR_ICONS, ...STARTER_WORK_OBJECTS, ...WORK_OBJECT_ICONS];

describe("the icon catalogue", () => {
  it("draws every icon as Material Icons ships it, byte for byte", () => {
    expect(ICON_CATALOGUE.map(({ name }) => name)).toEqual(SOURCES.map(({ name }) => name));
    for (const [index, { name, material }] of SOURCES.entries()) {
      const shipped = readFileSync(new URL(`filled/${material}.svg`, `file://${materialIcons}`));
      expect(ICON_CATALOGUE[index]!.artwork, `${name} (${material})`).toBe(shipped.toString());
    }
  });

  it("has a name of its own for every icon, one egon.io keeps: no white space, no number alone", () => {
    const names = ICON_CATALOGUE.map(({ name }) => name);
    expect(new Set(names.map((name) => name.toLowerCase())).size).toBe(names.length);
    for (const name of names) expect(name).toMatch(/^[A-Z][A-Za-z]*(-[A-Za-z]+)*$/);
  });

  it("draws every icon with fills, which is all egon-core colours", () => {
    for (const { name, artwork } of ICON_CATALOGUE)
      expect(artwork, name).not.toMatch(/stroke|fill/);
  });

  it("holds the icons of a new story, each in its category", () => {
    const starters = (category: string) =>
      Object.fromEntries(
        ICON_CATALOGUE.filter((icon) => icon.category === category)
          .slice(0, category === "actor" ? 3 : 6)
          .map(({ name, artwork }) => [name, artwork]),
      );
    expect(starters("actor")).toEqual(STARTER_ICON_SET.actors);
    expect(starters("workObject")).toEqual(STARTER_ICON_SET.workObjects);
  });
});

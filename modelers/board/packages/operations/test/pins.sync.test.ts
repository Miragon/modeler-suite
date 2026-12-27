/**
 * zod is a ranged peer: the engine's operation schemas and the kit's types are one zod's. A range
 * wider than the kit's would let a host install a zod the kit refuses; the board's schema model
 * takes no zod. That the exact devDependency lies in the range is
 * packages/renderer/test/peer-dependencies.sync.test.ts's.
 */
import { readFileSync } from "node:fs";
import { subset } from "semver";
import { expect, it } from "vitest";

/** the zod range a package takes as its peer */
const zodOf = (path: string): string => {
  const { peerDependencies } = JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as {
    peerDependencies: { zod: string };
  };
  return peerDependencies.zod;
};

it("takes no zod that @miragon/modeler-operations refuses", () => {
  const own = zodOf("../package.json");
  const kits = zodOf("../../../../../packages/operations/package.json");
  expect(subset(own, kits), `${own} in ${kits}`).toBe(true);
});

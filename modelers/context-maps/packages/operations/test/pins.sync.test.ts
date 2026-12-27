/**
 * zod is a ranged peer: the engine's operation schemas, the kit's types and the schema model's
 * schemas are one zod's. A range wider than the one of a package this one stands on would let a host
 * install a zod that package refuses. That the exact devDependency lies in the range is
 * packages/renderer/test/peer-dependencies.sync.test.ts's.
 */
import { readFileSync } from "node:fs";
import { subset } from "semver";
import { expect, it } from "vitest";

interface Manifest {
  name: string;
  peerDependencies: { zod: string };
}

const manifestAt = (path: string): Manifest =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as Manifest;

const { zod } = manifestAt("../package.json").peerDependencies;

it.each([
  manifestAt("../../schema-model/package.json"),
  manifestAt("../../../../../packages/operations/package.json"),
])("takes no zod that $name refuses", ({ peerDependencies }) => {
  expect(subset(zod, peerDependencies.zod), `${zod} in ${peerDependencies.zod}`).toBe(true);
});

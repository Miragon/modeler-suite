/**
 * zod is a ranged peer: the engine's operation schemas, the kit's types and the schema model's
 * schemas are one zod's. A range wider than the one of a package this one stands on would let a host
 * install a zod that package refuses, and neither npm nor pin-check notices a range that rejects the
 * exact version this workspace is tested with.
 */
import { readFileSync } from "node:fs";
import { satisfies, subset } from "semver";
import { expect, it } from "vitest";

interface Manifest {
  name: string;
  peerDependencies: { zod: string };
}

const manifestAt = <M extends Manifest>(path: string): M =>
  JSON.parse(readFileSync(new URL(path, import.meta.url), "utf8")) as M;

const own = manifestAt<Manifest & { devDependencies: { zod: string } }>("../package.json");
const { zod } = own.peerDependencies;

it.each([
  manifestAt("../../schema-model/package.json"),
  manifestAt("../../../../../packages/operations/package.json"),
])("takes no zod that $name refuses", ({ peerDependencies }) => {
  expect(subset(zod, peerDependencies.zod), `${zod} in ${peerDependencies.zod}`).toBe(true);
});

it("takes the zod its tests run with", () => {
  expect(satisfies(own.devDependencies.zod, zod), `${own.devDependencies.zod} in ${zod}`).toBe(
    true,
  );
});

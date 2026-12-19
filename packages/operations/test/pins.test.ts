/**
 * The kit's half of exact pins everywhere (design-iq ADR 0011): src/kit/manhattan.ts ports the
 * routes of diagram-js and crops them with path-intersection, the library diagram-js crops with,
 * so the kit's pin is the path-intersection every diagram-js of the suite resolves. Dependabot
 * bumps the two apart; this test holds them together. And zod, a ranged peer, accepts the exact
 * version the kit is checked with.
 */
import { readFileSync } from "node:fs";
import { satisfies, valid } from "semver";
import { expect, it } from "vitest";

interface Manifest {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  peerDependencies?: Record<string, string>;
}

interface LockedPackage {
  version?: string;
}

const manifest = JSON.parse(
  readFileSync(new URL("../package.json", import.meta.url), "utf8"),
) as Manifest;
const { packages } = JSON.parse(
  readFileSync(new URL("../../../package-lock.json", import.meta.url), "utf8"),
) as { packages: Record<string, LockedPackage> };

/** The version of `name` a package in `directory` (a lockfile key) resolves, as Node walks up. */
function resolvedFrom(directory: string, name: string): string | undefined {
  const segments = directory.split("/");
  for (let depth = segments.length; depth >= 0; depth--) {
    const folder = segments.slice(0, depth).join("/");
    const locked = packages[folder ? `${folder}/node_modules/${name}` : `node_modules/${name}`];
    if (locked?.version !== undefined) return locked.version;
  }
  return undefined;
}

it("pins path-intersection exactly at the version every diagram-js resolves", () => {
  const pin = manifest.dependencies?.["path-intersection"];
  expect(valid(pin), "an exact version").toBe(pin);
  const diagramJs = Object.keys(packages).filter((key) =>
    /(^|\/)node_modules\/diagram-js$/.test(key),
  );
  expect(diagramJs.length).toBeGreaterThan(0);
  expect(resolvedFrom("packages/operations", "path-intersection")).toBe(pin);
  for (const key of diagramJs) {
    expect(resolvedFrom(key, "path-intersection"), key).toBe(pin);
  }
});

it("takes zod as a ranged peer that accepts the exact version it is checked with", () => {
  const range = manifest.peerDependencies?.zod;
  const version = manifest.devDependencies?.zod;
  expect(valid(version), "an exact devDependency").toBe(version);
  expect(satisfies(version!, range!), `${version} in ${range}`).toBe(true);
});

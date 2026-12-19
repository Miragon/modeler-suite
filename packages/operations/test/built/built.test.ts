/**
 * The built package as its consumers load it (npm run build first; npm run build:shared at the
 * root): ESM only, both entries through the exports of package.json, path-intersection from
 * node_modules. consumer.mjs runs in a Node process of its own, so Node's loader resolves and
 * links dist/, not Vitest's. A CommonJS build broke exactly here: it had to require
 * path-intersection, an ESM-only package, and its routes threw.
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, expect, it } from "vitest";

import * as sourceConformance from "../../src/conformance.js";
import * as sourceKit from "../../src/index.js";

const PACKAGE = fileURLToPath(new URL("../..", import.meta.url));
const CONSUMER = fileURLToPath(new URL("consumer.mjs", import.meta.url));

interface Point {
  x: number;
  y: number;
}

interface Measured {
  resolved: { root: string; conformance: string; manifest: string };
  exports: { root: string[]; conformance: string[] };
  crop: { start: Point | null; end: Point | null; waypoints: Point[] };
  checks: Record<string, string>;
  saboteur: string;
  refusal: { code: string; isEngineRefusal: boolean; instanceOf: boolean };
}

let measured: Measured;

beforeAll(() => {
  expect(
    existsSync(new URL("../../dist/index.js", import.meta.url)),
    "dist/ is built: npm run build -w @miragon/modeler-operations",
  ).toBe(true);
  const child = spawnSync(process.execPath, [CONSUMER], {
    cwd: PACKAGE,
    encoding: "utf8",
    timeout: 120_000,
  });
  expect(child.status, child.stderr).toBe(0);
  measured = JSON.parse(child.stdout) as Measured;
});

it("resolves each entry to dist/ through the exports of package.json", () => {
  expect(measured.resolved.root).toMatch(/\/dist\/index\.js$/);
  expect(measured.resolved.conformance).toMatch(/\/dist\/conformance\.js$/);
  expect(measured.resolved.manifest).toMatch(/\/packages\/operations\/package\.json$/);
});

it("exports from each entry what its source barrel exports", () => {
  expect(measured.exports.root).toEqual(Object.keys(sourceKit).sort());
  expect(measured.exports.conformance).toEqual(Object.keys(sourceConformance).sort());
});

it("crops a route at the outlines it crosses, with path-intersection", () => {
  expect(measured.crop).toEqual({
    start: { x: 100, y: 50 },
    end: { x: 200, y: 50 },
    waypoints: [
      { x: 100, y: 50 },
      { x: 200, y: 50 },
    ],
  });
});

it("runs every engine check on the toy through directHost, and each holds", () => {
  expect(measured.checks).toEqual(
    Object.fromEntries(Object.keys(sourceConformance.CONFORMANCE).map((name) => [name, "holds"])),
  );
});

it("fails the check a saboteur breaks: random ids fail K4", () => {
  expect(measured.saboteur).toMatch(/^K4 example 0/);
});

it("tells a refusal the toy of ./conformance throws by the brand of .", () => {
  expect(measured.refusal).toEqual({ code: "usage", isEngineRefusal: true, instanceOf: true });
});

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { KOMET, WORDMARK, type LogoGeometry } from "../src/dom/watermark-geometry.js";

function fixture(name: string): string {
  return readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), "..", "fixtures", "brand", name),
    "utf8",
  );
}

function shapesOf(svg: string): [string, string][] {
  return [...svg.matchAll(/<(path|polygon)\b[^>]*?(?:\sd|\spoints)="([^"]+)"/g)].map((match) => [
    match[1]!,
    match[2]!,
  ]);
}

function expectSameAs(geometry: LogoGeometry, file: string): void {
  const svg = fixture(file);
  expect(geometry.viewBox).toBe(/viewBox="([^"]+)"/.exec(svg)?.[1]);
  expect(geometry.shapes.map(([tag, value]) => [tag, value])).toEqual(shapesOf(svg));
}

describe("watermark geometry", () => {
  it("is the comet of the vendored corporate-identity file, unchanged", () => {
    expectSameAs(KOMET, "miragon-komet-gruen.svg");
  });

  it("is the wordmark of the vendored corporate-identity file, unchanged", () => {
    expectSameAs(WORDMARK, "miragon-logo-gruen.svg");
  });
});

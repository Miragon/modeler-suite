import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

/**
 * Probes of a dependency-cruiser config: each rule gets a probe file with an import it forbids,
 * cruised with the real config, so a rule that stops matching (a renamed folder, a resolved path of
 * another shape) fails its test instead of letting everything through.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DEPCRUISE = join(ROOT, "node_modules/.bin/depcruise");

export interface Probe {
  /** The probe's path from the config's folder; it must not exist yet. */
  file: string;
  code: string;
  /**
   * The rule the probe breaks. Without one, the probe breaks nothing itself (a cycle is reported
   * once, from its first file).
   */
  rule?: string;
}

interface Violation {
  from: string;
  to: string;
  rule: { name: string };
}

/**
 * Writes the probes into `folder` (from the root, or absolute), cruises them there with `config`
 * (the folder's own .dependency-cruiser.cjs unless named) and removes them again.
 */
export function violationsOf(
  folder: string,
  probes: readonly Probe[],
  config = ".dependency-cruiser.cjs",
): Violation[] {
  const root = resolve(ROOT, folder);
  try {
    for (const probe of probes) {
      mkdirSync(dirname(join(root, probe.file)), { recursive: true });
      writeFileSync(join(root, probe.file), probe.code, { flag: "wx" });
    }
    const cruise = spawnSync(
      DEPCRUISE,
      [...probes.map((probe) => probe.file), "--config", config, "--output-type", "json"],
      { cwd: root, encoding: "utf8" },
    );
    if (!cruise.stdout) throw new Error(`depcruise in ${folder} failed: ${cruise.stderr}`);
    const result = JSON.parse(cruise.stdout) as { summary: { violations: Violation[] } };
    return result.summary.violations;
  } finally {
    for (const probe of probes) rmSync(join(root, probe.file), { force: true });
  }
}

/** Every probe with a rule breaks it; a probe without one breaks nothing. */
export function expectProbes(folder: string, probes: readonly Probe[], config?: string) {
  const violations = violationsOf(folder, probes, config);
  for (const probe of probes) {
    const found = violations.filter((violation) => violation.from === probe.file);
    if (probe.rule) {
      expect(
        found.map((violation) => violation.rule.name),
        probe.file,
      ).toContain(probe.rule);
    } else {
      expect(found, probe.file).toEqual([]);
    }
  }
}

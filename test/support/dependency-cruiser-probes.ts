import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect } from "vitest";

/**
 * Guards a dependency-cruiser config: each rule gets a probe file with an import it forbids,
 * cruised with the real config, so a rule that stops matching (a renamed folder, a resolved path of
 * another shape) fails a test instead of letting everything through.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const DEPCRUISE = join(ROOT, "node_modules/.bin/depcruise");
const require = createRequire(import.meta.url);

export interface Probe {
  /** The probe's path from the config's folder; it must not exist yet. */
  file: string;
  code: string;
  /**
   * The rule the probe breaks. Without one, the probe breaks nothing itself (a cycle is reported
   * once, from its first file).
   */
  rule?: string;
  /** Where the rule reports the probe: the file, or for a folder rule such as a folder cycle its folder. */
  from?: string;
}

interface Violation {
  from: string;
  to: string;
  rule: { name: string };
}

/**
 * Writes the probes into `folder` (from the root, or absolute), cruises them with `config` (the
 * folder's own .dependency-cruiser.cjs unless named) and removes them and their folders again.
 */
function violationsOf(folder: string, probes: readonly Probe[], config: string): Violation[] {
  const targets = probes.filter((probe) => /\.tsx?$/.test(probe.file)).map((probe) => probe.file);
  const root = resolve(ROOT, folder);
  const madeFolders: string[] = [];
  try {
    for (const probe of probes) {
      const made = mkdirSync(dirname(join(root, probe.file)), { recursive: true });
      if (made !== undefined) madeFolders.push(made);
      writeFileSync(join(root, probe.file), probe.code, { flag: "wx" });
    }
    const cruise = spawnSync(DEPCRUISE, [...targets, "--config", config, "--output-type", "json"], {
      cwd: root,
      encoding: "utf8",
    });
    if (!cruise.stdout) throw new Error(`depcruise in ${folder} failed: ${cruise.stderr}`);
    const result = JSON.parse(cruise.stdout) as { summary: { violations: Violation[] } };
    return result.summary.violations;
  } finally {
    for (const probe of probes) rmSync(join(root, probe.file), { force: true });
    for (const made of madeFolders) rmSync(made, { recursive: true, force: true });
  }
}

/** Every probe with a rule breaks it; a probe without one breaks nothing. */
export function expectProbes(
  folder: string,
  probes: readonly Probe[],
  config = ".dependency-cruiser.cjs",
) {
  const violations = violationsOf(folder, probes, config);
  for (const probe of probes) {
    const found = violations.filter((violation) => violation.from === (probe.from ?? probe.file));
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

/** Every rule of the folder's config has a probe, so a rule added without one fails. */
export function expectEveryRuleProbed(folder: string, probes: readonly Probe[]) {
  const config = require(join(ROOT, folder, ".dependency-cruiser.cjs")) as {
    forbidden: { name: string }[];
  };
  const probed = new Set(probes.map((probe) => probe.rule));
  expect(config.forbidden.map((rule) => rule.name).filter((name) => !probed.has(name))).toEqual([]);
}

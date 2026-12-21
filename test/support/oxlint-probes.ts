import { spawnSync } from "node:child_process";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Guards an Oxlint config: probe files are written into a root, linted with the root's own
 * config in one run and removed again, so a rule that stops matching (a renamed folder, a glob of
 * another shape) fails a test instead of letting everything through.
 */

const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const OXLINT = join(ROOT, "node_modules/.bin/oxlint");

export interface LintProbe {
  /** The probe's path from the root; it must not exist yet, unless the probe has no code. */
  readonly file: string;
  /** What the probe holds; without it the probe is the file as it stands, left as it is. */
  readonly code?: string;
}

interface Diagnostic {
  readonly code?: string;
  readonly message: string;
  readonly filename: string;
}

export class OxlintProbes {
  /**
   * The rules each probe breaks, by its path from the root, named as a config names them
   * (`no-restricted-imports`, `encapsulation/no-module-state`, `typescript/no-floating-promises`).
   */
  static rulesReported(
    root: string,
    probes: readonly LintProbe[],
    { typeAware = false }: { readonly typeAware?: boolean } = {},
  ): ReadonlyMap<string, readonly string[]> {
    const folder = join(ROOT, root);
    const madeFolders: string[] = [];
    try {
      for (const probe of probes) {
        if (probe.code === undefined) continue;
        const made = mkdirSync(dirname(join(folder, probe.file)), { recursive: true });
        if (made !== undefined) madeFolders.push(made);
        writeFileSync(join(folder, probe.file), probe.code, { flag: "wx" });
      }
      const flags = typeAware ? ["--type-aware"] : [];
      const run = spawnSync(OXLINT, [...flags, "-f", "json", ...probes.map((p) => p.file)], {
        cwd: folder,
        encoding: "utf8",
      });
      const diagnostics = OxlintProbes.#diagnosticsOf(run.stdout, run.stderr, root);
      return new Map(
        probes.map((probe) => [
          probe.file,
          diagnostics
            .filter((diagnostic) => diagnostic.filename === probe.file)
            .map((diagnostic) => OxlintProbes.ruleName(diagnostic.code ?? "parse")),
        ]),
      );
    } finally {
      for (const probe of probes) {
        if (probe.code !== undefined) rmSync(join(folder, probe.file), { force: true });
      }
      for (const made of madeFolders) rmSync(made, { recursive: true, force: true });
    }
  }

  /** `eslint(complexity)` → `complexity`, `encapsulation(no-open-field)` → `encapsulation/no-open-field`. */
  static ruleName(code: string): string {
    const match = /^([\w-]+)\((.+)\)$/.exec(code);
    if (!match) return code;
    const [, plugin, rule] = match;
    return plugin === "eslint" ? rule! : `${plugin}/${rule}`;
  }

  static #diagnosticsOf(stdout: string, stderr: string, root: string): readonly Diagnostic[] {
    try {
      return (JSON.parse(stdout) as { diagnostics: Diagnostic[] }).diagnostics;
    } catch {
      throw new Error(`oxlint in ${root} failed: ${stdout}${stderr}`);
    }
  }
}

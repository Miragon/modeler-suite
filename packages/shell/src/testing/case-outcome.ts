import type { ShellHost } from "../core/index.js";
import type { ShellCaseOutcome, ShellSkip } from "./harness.js";

/**
 * How one case on one host ends: it fails with its problems, or passes with the skips it met.
 */
export class CaseOutcome {
  constructor(
    private readonly caseName: string,
    private readonly host: ShellHost,
  ) {}

  /** The error a failed case throws, each problem once. */
  error(problems: readonly string[]): Error {
    const unique = [...new Set(problems)];
    return new Error(
      `@miragon/modeler-shell conformance: ${this.caseName} (${this.host} host)\n${unique.map((problem) => `- ${problem}`).join("\n")}`,
    );
  }

  finish(problems: readonly string[], skipped: Iterable<ShellSkip>): ShellCaseOutcome | void {
    if (problems.length > 0) throw this.error(problems);
    const seen = new Set<string>();
    const unique = [...skipped].filter((skip) => !seen.has(skip.reason) && seen.add(skip.reason));
    return unique.length > 0 ? { skipped: unique } : undefined;
  }

  /** The skip of a document check the harness cannot feed. */
  static documentStateSkip(unverified: string): ShellSkip {
    return {
      hook: "documentState",
      reason: `harness.documentState is undefined: ${unverified} was not verified`,
    };
  }
}

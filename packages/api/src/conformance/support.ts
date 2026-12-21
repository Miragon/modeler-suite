import type { CaseOutcome, InteractionState } from "./harness.js";

/**
 * A law a modeler broke: the error a case fails with.
 */
export class Violation extends Error {
  private constructor(message: string) {
    super(`modeler-api conformance: ${message}`);
  }

  static raise(message: string): never {
    throw new Violation(message);
  }
}

/**
 * What a case ends with once it ran: the advisories on what a modeler does not follow, and the laws
 * it could not verify, reported as a skip.
 */
export class Verdict {
  constructor(private readonly unverified: readonly string[] = []) {}

  /** one advisory that names the first findings under `lead`, none without a finding */
  advisedOn(findings: readonly string[], lead: string, recommendation: string): CaseOutcome {
    if (findings.length === 0) return this.advised(undefined);
    const more =
      findings.length > SHOWN_FINDINGS ? `; and ${findings.length - SHOWN_FINDINGS} more` : "";
    return this.advised(
      `${lead}: ${findings.slice(0, SHOWN_FINDINGS).join("; ")}${more} — ${recommendation}`,
    );
  }

  advised(advice: string | undefined): CaseOutcome {
    return {
      ...(this.unverified.length === 0 ? {} : { skipped: this.unverified.join("; ") }),
      ...(advice === undefined ? {} : { advisories: [advice] }),
    };
  }
}

/**
 * A value as its JSON text shows it: two values that serialize alike are the same, and a view state
 * must serialize without a non-finite number.
 */
export class JsonSnapshot {
  constructor(private readonly value: unknown) {}

  sameAs(other: unknown): boolean {
    return JSON.stringify(this.value) === JSON.stringify(other);
  }

  /** a view state with NaN/Infinity is what a detached or 0×0 host produces */
  assertFinite(when: string): void {
    const json = JSON.stringify(this.value, (_key, value: unknown) =>
      typeof value === "number" && !Number.isFinite(value) ? "__non_finite__" : value,
    );
    if (json?.includes("__non_finite__")) {
      Violation.raise(
        `getViewState() ${when} contains a non-finite number — the host has no size (mount into attachedHost())`,
      );
    }
  }
}

export const UNKNOWN_ELEMENT_ID = "__modeler_api_no_such_id__";

export type Focusable = Element & HTMLOrSVGElement;

const SHOWN_FINDINGS = 12;

export type KeyedInstance = "modeler" | "viewer";

/**
 * The interaction a step left: whether it is the one a case opened, and how an advice names it.
 */
export class InteractionAfter {
  constructor(private readonly after: InteractionState | undefined) {}

  keeps(opened: InteractionState): boolean {
    return this.after?.elementId === opened.elementId && this.after?.text === opened.text;
  }

  /** what the step did to an interaction it did not keep */
  leftOpen(): string {
    return this.after === undefined ? "closed it" : `left ${JSON.stringify(this.after)} open`;
  }
}

/**
 * A time bound on a promise, so a case that waits on a modeler cannot hang the run.
 */
export class Bound {
  constructor(private readonly ms: number) {}

  /** what `promise` settles with, or `onTimeout` once the bound has passed without it settling */
  async race<T>(promise: Promise<T>, onTimeout: T): Promise<T> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const bound = new Promise<T>((resolve) => {
      timer = setTimeout(() => resolve(onTimeout), this.ms);
    });
    try {
      return await Promise.race([promise, bound]);
    } finally {
      clearTimeout(timer);
    }
  }
}

/**
 * A step whose throw a case records instead of failing on it.
 */
export class Attempt {
  constructor(private readonly step: () => Promise<void> | void) {}

  async error(): Promise<string | undefined> {
    try {
      await this.step();
      return undefined;
    } catch (error) {
      return String(error);
    }
  }
}

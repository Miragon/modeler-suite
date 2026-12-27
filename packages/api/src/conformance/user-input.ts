import type { ConformanceHarness, GestureKind } from "./harness.js";
import { Bound } from "./support.js";

export const GESTURE_KINDS: readonly GestureKind[] = ["move", "create", "createOffCanvas"];

/**
 * a modeler may let an import wait while the user holds something or acts: without a bound, a
 * missed recommendation would hang the run instead of advising
 */
export const HELD_IMPORT_BOUND_MS = 2000;

export type BoundedOutcome =
  { unsettled: true; rejected?: undefined } | { unsettled?: undefined; rejected?: string };

/**
 * An import a modeler may let wait while the user holds something or acts, raced against
 * HELD_IMPORT_BOUND_MS.
 */
export class HeldImport<T> {
  constructor(private readonly promise: Promise<T>) {}

  settled(): Promise<BoundedOutcome> {
    return new Bound(HELD_IMPORT_BOUND_MS).race(
      this.promise.then(
        (): BoundedOutcome => ({}),
        (error: unknown): BoundedOutcome => ({ rejected: String(error) }),
      ),
      { unsettled: true },
    );
  }

  result(this: HeldImport<ListenerImportResult>): Promise<ListenerImportResult> {
    return new Bound(HELD_IMPORT_BOUND_MS).race(this.promise, { unsettled: true });
  }
}

export interface LegFindings {
  findings: string[];
  /**
   * the leg's import waited for the user: the case advises on it and runs no further leg, whose
   * imports would queue behind one that may never settle
   */
  stop?: true;
}

/**
 * A listener's subscription, which ends at most once: the contract does not say that a second
 * unsubscribe is harmless.
 */
export class Subscription {
  #ended = false;

  constructor(private readonly unsubscribe: () => void) {}

  end(): void {
    if (this.#ended) return;
    this.#ended = true;
    this.unsubscribe();
  }
}

/**
 * The errors that reach the window while a case runs: a throw in a pointer listener reaches no
 * caller.
 */
export class WindowErrors {
  readonly #errors: string[] = [];
  readonly #view: Window | undefined;

  private constructor(view: Window | undefined) {
    this.#view = view;
    view?.addEventListener("error", this.#onError);
    view?.addEventListener("unhandledrejection", this.#onRejection);
  }

  static listen(
    view: Window | undefined = typeof window === "undefined" ? undefined : window,
  ): WindowErrors {
    return new WindowErrors(view);
  }

  get errors(): readonly string[] {
    return this.#errors;
  }

  /** one finding per error, `around` saying when the errors came */
  findings(around: string): string[] {
    return this.#errors.map((error) => `an error reached the window ${around}: ${error}`);
  }

  stop(): void {
    this.#view?.removeEventListener("error", this.#onError);
    this.#view?.removeEventListener("unhandledrejection", this.#onRejection);
  }

  readonly #onError = (event: ErrorEvent): void => {
    this.#errors.push(String(event.error ?? event.message));
    event.preventDefault();
  };

  readonly #onRejection = (event: PromiseRejectionEvent): void => {
    this.#errors.push(String(event.reason));
    event.preventDefault();
  };
}

export interface InteractionWatch {
  readonly delivered: boolean[];
  /** deliveries during which `active()` returned another value than the listener got */
  mismatches: number;
  stop(): void;
}

export interface ImportedLeg {
  text: string;
  what: string;
}

export type GestureStarter = NonNullable<ConformanceHarness["startGesture"]>;

export interface ListenerImportResult {
  exported?: string;
  rejected?: string;
  unsettled?: true;
}

export interface ActionLegFindings extends LegFindings {
  unverified?: string;
}

/**
 * the gestures whose start the drag-start case imports at: diagram-js activates a move once the
 * press has passed the drag threshold, a palette create at once
 */
export const DRAG_START_KINDS: readonly GestureKind[] = ["move", "create"];

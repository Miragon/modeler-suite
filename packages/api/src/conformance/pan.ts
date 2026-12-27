import type { CollaborativeModeler } from "../index.js";
import type { CaseOutcome, ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, Verdict, JsonSnapshot, Attempt } from "./support.js";
import {
  HELD_IMPORT_BOUND_MS,
  HeldImport,
  type LegFindings,
  WindowErrors,
  type ImportedLeg,
} from "./user-input.js";

/** The view states a pan's run reads back, in the order it reads them. */
interface PanViews {
  readonly atRest: unknown;
  readonly panned: unknown;
  readonly imported: unknown;
  /** after the host restored the view, if it does */
  readonly current: unknown;
  /** after the pan's next step */
  readonly after: unknown;
}

/**
 * The pan case: an import during a held pan, and a pan that runs on through an import.
 */
class PanCheck {
  private constructor(
    private readonly harness: ConformanceHarness,
    private readonly modeler: CollaborativeModeler,
    private readonly startPan: PanStarter,
  ) {}

  /**
   * two view states alike up to float noise: the same JSON shape, each number within a millionth of
   * its size. A pan computes the same view along another path of float operations after an import
   */
  static #closeTo(left: unknown, right: unknown): boolean {
    if (typeof left === "number" && typeof right === "number") {
      return Math.abs(left - right) <= 1e-6 * Math.max(1, Math.abs(left), Math.abs(right));
    }
    if (Array.isArray(left) && Array.isArray(right)) {
      return (
        left.length === right.length &&
        left.every((value, index) => PanCheck.#closeTo(value, right[index]))
      );
    }
    if (left !== null && right !== null && typeof left === "object" && typeof right === "object") {
      const keys = Object.keys(left).sort();
      if (!new JsonSnapshot(keys).sameAs(Object.keys(right).sort())) return false;
      return keys.every((key) =>
        PanCheck.#closeTo(
          (left as Record<string, unknown>)[key],
          (right as Record<string, unknown>)[key],
        ),
      );
    }
    return left === right;
  }

  /**
   * `base` moved as one step moved the view from `from` to `to`: each number shifted by what the
   * step changed in it, everything else as `base` holds it. The view state stays opaque to the kit,
   * but a pan moves its numbers by the same amount on every step. `UNFOLLOWED` where the three
   * readbacks differ in shape, or where the step changed something that is no number
   */
  static #shiftedBy(base: unknown, from: unknown, to: unknown): unknown {
    if (typeof base === "number" && typeof from === "number" && typeof to === "number") {
      return base + (to - from);
    }
    if (Array.isArray(base) && Array.isArray(from) && Array.isArray(to)) {
      if (base.length !== from.length || base.length !== to.length) return UNFOLLOWED;
      const items = base.map((value: unknown, index) =>
        PanCheck.#shiftedBy(value, from[index], to[index]),
      );
      return items.includes(UNFOLLOWED) ? UNFOLLOWED : items;
    }
    if (
      base !== null &&
      from !== null &&
      to !== null &&
      typeof base === "object" &&
      typeof from === "object" &&
      typeof to === "object"
    ) {
      const keys = Object.keys(base).sort();
      if (
        !new JsonSnapshot(keys).sameAs(Object.keys(from).sort()) ||
        !new JsonSnapshot(keys).sameAs(Object.keys(to).sort())
      ) {
        return UNFOLLOWED;
      }
      const shifted: Record<string, unknown> = {};
      for (const key of keys) {
        const value = PanCheck.#shiftedBy(
          (base as Record<string, unknown>)[key],
          (from as Record<string, unknown>)[key],
          (to as Record<string, unknown>)[key],
        );
        if (value === UNFOLLOWED) return UNFOLLOWED;
        shifted[key] = value;
      }
      return shifted;
    }
    return from === to ? base : UNFOLLOWED;
  }

  /** whether the pan's next step went on from the view it should, as the views read back show it */
  static #stepFindings(
    { atRest, panned, imported, current, after }: PanViews,
    leg: ImportedLeg,
    hostRestoresView: boolean,
  ): string[] {
    const findings: string[] = [];
    if (hostRestoresView) {
      const stepped = PanCheck.#shiftedBy(current, atRest, panned);
      if (PanCheck.#closeTo(current, imported) && !PanCheck.#closeTo(imported, panned)) {
        findings.push(
          `setViewState after ${leg.what} was imported during a pan had no effect: getViewState() still read back the view the import left, so the pan went on from that view instead of the one the host restored (L5)`,
        );
      } else if (
        stepped === UNFOLLOWED
          ? PanCheck.#closeTo(after, current)
          : !PanCheck.#closeTo(after, stepped)
      ) {
        findings.push(
          `a pan's next step after ${leg.what} was imported during it did not go on from the view the host restored after the import (setViewState with the view from before the import, L5): the step did not move that view as the pan's first step had moved the view before it`,
        );
      }
    } else if (PanCheck.#closeTo(after, imported)) {
      findings.push(
        `a pan stopped when ${leg.what} was imported during it (its next step left the view where the import had put it)`,
      );
    } else if (PanCheck.#closeTo(imported, atRest) && !PanCheck.#closeTo(after, panned)) {
      findings.push(
        `a pan's next step after ${leg.what} was imported during it did not go on from the view the import left: it put the view where the pan would have brought the view from before the import`,
      );
    }
    return findings;
  }

  /**
   * one pan held on a fresh import of `canonicalTexts[0]` over an accepted import of `leg`, then
   * moved one step and released; what the recommendation finds. With `hostRestoresView` the host
   * takes `getViewState()` during the pan, before the import, and calls `setViewState` with it
   * after the import, as a host that keeps the user's viewport does (L5): the restore must take
   * while the pan is held, and the pan's next step must go on from that view as it went on from the
   * view before the import
   */
  async #panOverAnImport(leg: ImportedLeg, hostRestoresView: boolean): Promise<LegFindings> {
    const kit = HarnessUnderTest.of(this.harness);
    const subject = ModelerUnderTest.of(this.modeler);
    const findings: string[] = [];
    await subject.importOrFail(leg.text, `importText(${leg.what}) rejected`);
    const expected = subject.exportOrFail(`after importing ${leg.what}`);
    await kit.importFirstText(this.modeler);
    await kit.settle();
    const atRest = this.modeler.getViewState();
    const watch = subject.watchInteraction();
    const errors = WindowErrors.listen();
    try {
      const pan = await this.startPan(this.modeler);
      const panned = this.modeler.getViewState();
      if (PanCheck.#closeTo(panned, atRest)) {
        Violation.raise(
          "startPan left the view as the import had fitted it — the case proves nothing (startPan presses on the canvas and moves past the drag threshold, so the view pans)",
        );
      }
      let activeDuringPan = this.modeler.interaction?.active() === true;
      const { calls, importing, outcome } = await kit.importWhileHeld(this.modeler, leg.text);
      if (calls > 0) {
        Violation.raise(
          `importing ${leg.what} during a pan fired onContentChanged ${calls}x — an import is silent (L1; if every import emits, see the L1 cases first)`,
        );
      }
      if (outcome.unsettled) {
        findings.push(
          `importing ${leg.what} during a pan had not settled ${HELD_IMPORT_BOUND_MS / 1000} s later — the import waited for the pan to end instead of leaving it running`,
        );
        await new Attempt(() => pan.drop()).error();
        const released = await new HeldImport(importing).settled();
        if (released.unsettled) {
          findings.push(
            `importing ${leg.what} during a pan had not settled ${HELD_IMPORT_BOUND_MS / 1000} s after the pan's release either`,
          );
        } else if (released.rejected !== undefined) {
          Violation.raise(`importText(${leg.what}) rejected during a pan: ${released.rejected}`);
        }
        return { findings, stop: true };
      }
      if (outcome.rejected !== undefined) {
        Violation.raise(`importText(${leg.what}) rejected during a pan: ${outcome.rejected}`);
      }
      const imported = this.modeler.getViewState();
      if (hostRestoresView) this.modeler.setViewState(panned);
      const current = this.modeler.getViewState();
      const moveThrown = await new Attempt(() => pan.move()).error();
      const after = this.modeler.getViewState();
      activeDuringPan ||= this.modeler.interaction?.active() === true;
      findings.push(
        ...PanCheck.#stepFindings(
          { atRest, panned, imported, current, after },
          leg,
          hostRestoresView,
        ),
      );
      if (moveThrown !== undefined) {
        findings.push(`a pan's next step after an import of ${leg.what} threw ${moveThrown}`);
      }
      let dropThrown: string | undefined;
      const dropped = await kit.changeEvents(this.modeler, async () => {
        dropThrown = await new Attempt(() => pan.drop()).error();
      });
      if (dropped.calls > 0) {
        Violation.raise(
          `releasing a pan fired onContentChanged ${dropped.calls}x — a pan changes the view, never the document (L3)`,
        );
      }
      if (dropThrown !== undefined) {
        findings.push(`releasing a pan after an import of ${leg.what} threw ${dropThrown}`);
      }
      findings.push(...errors.findings(`during a pan over an import of ${leg.what}`));
      if (activeDuringPan) findings.push("interaction.active() was true during a pan");
      else if (watch && watch.delivered.length > 0) {
        findings.push(
          `interaction.onChange delivered ${JSON.stringify(watch.delivered)} during a pan`,
        );
      }
      if (subject.exportOrFail(`after a pan over an import of ${leg.what}`) !== expected) {
        findings.push(`a pan over an import of ${leg.what} changed the document`);
      }
      findings.push(
        ...(await kit.nextMutateAppliesOrFail(
          this.modeler,
          "a pan",
          `a pan over an import of ${leg.what}`,
        )),
      );
    } finally {
      errors.stop();
      watch?.stop();
    }
    return { findings };
  }

  /** a change event fails (L1, L3); the rest only 1.6 RECOMMENDS */
  static async panRunsOnThroughAnImport(harness: ConformanceHarness): Promise<CaseOutcome> {
    const kit = HarnessUnderTest.of(harness);
    if (!harness.startPan) {
      return {
        skipped:
          "startPan is undefined — that a pan is no gesture and runs on through an import (RECOMMENDED since 1.6) was not checked",
      };
    }
    const startPan = harness.startPan;
    const findings: string[] = [];
    const runs = kit
      .importedLegs()
      .flatMap((leg) => [false, true].map((hostRestoresView) => ({ leg, hostRestoresView })));
    const modeler = await harness.create();
    const check = new PanCheck(harness, modeler, startPan);
    try {
      for (const { leg, hostRestoresView } of runs) {
        const found = await check.#panOverAnImport(leg, hostRestoresView);
        findings.push(...found.findings);
        if (found.stop) break;
      }
    } finally {
      modeler.destroy();
    }
    return new Verdict(kit.oneTextOnly("an import during a pan")).advisedOn(
      findings,
      "a pan met an import",
      "RECOMMENDED (since 1.6): a pan is no gesture (interaction.active() stays false and onChange is not called), and an import leaves it running: it goes on from the current view (the one the import left, or one the host sets after it) and never puts a view from before back",
    );
  }
}

const UNFOLLOWED = Symbol("unfollowed");

type PanStarter = NonNullable<ConformanceHarness["startPan"]>;

export const panCase: ConformanceCase = {
  name: "pan (recommended, 1.6): a pan is no gesture, and it runs on through an import from the current view, the one the import left or the one the host restores",
  run: PanCheck.panRunsOnThroughAnImport,
};

import type { CollaborativeModeler, ElementsSurface } from "../index.js";
import type {
  CaseOutcome,
  ConformanceCase,
  ConformanceHarness,
  GestureKind,
  HeldGesture,
} from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Verdict, Attempt } from "./support.js";
import {
  HELD_IMPORT_BOUND_MS,
  HeldImport,
  Subscription,
  WindowErrors,
  type GestureStarter,
  type ListenerImportResult,
  type ActionLegFindings,
  DRAG_START_KINDS,
} from "./user-input.js";

/**
 * The drag-start case: an import at the start of a drag.
 */
class DragStartCheck {
  private constructor(
    private readonly harness: ConformanceHarness,
    private readonly startGesture: GestureStarter,
  ) {}

  /** the drop of the drag, if it started; a finding if the drop threw */
  static async #drop(held: HeldGesture | undefined, during: string): Promise<string[]> {
    if (!held) return [];
    const thrown = await new Attempt(() => held.drop()).error();
    return thrown === undefined ? [] : [`the drop after ${during} threw ${thrown}`];
  }

  /** what an import that settled at the drag's start left: its document, and no running drag */
  static #onceSettled(
    modeler: CollaborativeModeler,
    outcome: ListenerImportResult,
    expected: string,
    during: string,
  ): string[] {
    const findings: string[] = [];
    if (outcome.rejected !== undefined) {
      findings.push(`${during} rejected: ${outcome.rejected}`);
    } else if (outcome.exported !== expected) {
      findings.push(
        `when the Promise of ${during} settled, exportText() did not return the imported document`,
      );
    }
    if (modeler.interaction?.active()) {
      findings.push(
        `interaction.active() was still true once ${during} had settled — the import did not end the drag`,
      );
    }
    return findings;
  }

  async #importAtTheStart(
    modeler: CollaborativeModeler,
    elements: ElementsSurface,
    kind: GestureKind,
  ): Promise<ActionLegFindings> {
    const kit = HarnessUnderTest.of(this.harness);
    const subject = ModelerUnderTest.of(modeler);
    const [leg] = kit.importedLegs();
    if (leg === undefined) return { findings: [] };
    await subject.importOrFail(leg.text, `importText(${leg.what}) rejected`);
    const expected = subject.exportOrFail(`after importing ${leg.what}`);
    await kit.importFirstText(modeler);
    await kit.settle();
    // a selection the drag's start clears: diagram-js's Dragging.move empties it while it activates
    // the drag, and reads the drag again once the selection listeners have run (#336)
    const selected = elements.list()[0]?.id;
    if (selected === undefined || !elements.reveal(selected)) {
      return {
        findings: [],
        unverified: `elements.list() reports no element of canonicalTexts[0] that reveal() selects — an import at the start of a ${kind} was not checked`,
      };
    }
    await kit.settle();
    const during = `importing ${leg.what} from the selection listener at the start of a ${kind}`;
    const findings: string[] = [];
    let result: Promise<ListenerImportResult> | undefined;
    let changes = 0;
    const offSelection = new Subscription(
      elements.onSelection(() => {
        if (result === undefined) result = subject.importFromAListener(leg.text);
      }),
    );
    const offChanges = new Subscription(
      modeler.onContentChanged(() => {
        changes += 1;
      }),
    );
    const errors = WindowErrors.listen();
    try {
      let held: HeldGesture | undefined;
      const thrown = await new Attempt(async () => {
        held = await this.startGesture(modeler, kind);
      }).error();
      if (result === undefined) {
        if (held) await new Attempt(() => held?.cancel()).error();
        return {
          findings,
          unverified: `the selection listener heard nothing at the start of a ${kind} with '${selected}' revealed${thrown === undefined ? "" : `, and startGesture threw ${thrown}`} — an import at a drag's start was not checked`,
        };
      }
      const outcome = await new HeldImport(result).result();
      if (thrown !== undefined)
        findings.push(`the start of a ${kind} threw ${thrown} while ${during}`);
      if (outcome.unsettled) {
        findings.push(
          `${during} had not settled ${HELD_IMPORT_BOUND_MS / 1000} s later — the import waited for the drag to end instead of ending it once the drag had started`,
        );
        findings.push(...(await DragStartCheck.#drop(held, during)));
        if ((await new HeldImport(result).result()).unsettled) {
          findings.push(
            `${during} had not settled ${HELD_IMPORT_BOUND_MS / 1000} s after the drop either`,
          );
        }
        findings.push(...errors.findings(`around ${during}`));
        return { findings, stop: true };
      }
      findings.push(...DragStartCheck.#onceSettled(modeler, outcome, expected, during));
      const beforeTheDrop = changes;
      if (beforeTheDrop > 0) {
        findings.push(
          `onContentChanged fired ${beforeTheDrop}x between the start of a ${kind} and its drop while ${during}`,
        );
      }
      findings.push(...(await DragStartCheck.#drop(held, during)));
      await kit.settle();
      const dropped = changes - beforeTheDrop;
      findings.push(...errors.findings(`around ${during}`));
      const out = subject.exportedNow();
      if (out === undefined) {
        findings.push(`exportText() threw after the drop that followed ${during}`);
        return { findings };
      }
      if (outcome.rejected === undefined && (dropped > 0 || out !== expected)) {
        findings.push(
          `the drop after ${during} applied the ${kind}${dropped > 0 ? ` (onContentChanged ${dropped}x)` : ""} — the import did not end the drag it met at its start`,
        );
      }
      offChanges.end();
      if (out === expected) {
        findings.push(...(await kit.undoAfterTheImport(modeler, out, during, "the drag")));
      }
    } finally {
      offSelection.end();
      offChanges.end();
      errors.stop();
    }
    findings.push(...(await kit.nextMutateApplies(modeler, during)));
    return { findings };
  }

  /**
   * the drag's start empties the selection while diagram-js activates the drag (#336). Per kind the
   * case first proves that a drop applies; 1.6 only RECOMMENDS the rest
   */
  static async importAtADragsStart(harness: ConformanceHarness): Promise<CaseOutcome> {
    const kit = HarnessUnderTest.of(harness);
    if (!harness.startGesture) {
      return {
        skipped:
          "startGesture is undefined — that an import from the selection listener at a drag's start runs once the drag has started and then ends it (RECOMMENDED since 1.6) was not checked",
      };
    }
    const startGesture = harness.startGesture;
    const check = new DragStartCheck(harness, startGesture);
    const findings: string[] = [];
    const unverified = kit.oneTextOnly("an import at a drag's start");
    for (const kind of DRAG_START_KINDS) {
      const modeler = await harness.create();
      try {
        const elements = modeler.elements;
        if (!elements) {
          unverified.push(
            "the modeler exposes no elements surface (optional) — an import from the selection listener at a drag's start was not checked",
          );
          break;
        }
        await kit.expectDropApplies(modeler, startGesture, kind);
        const outcome = await check.#importAtTheStart(modeler, elements, kind);
        findings.push(...outcome.findings);
        if (outcome.unverified !== undefined) unverified.push(outcome.unverified);
        if (outcome.stop) break;
      } finally {
        modeler.destroy();
      }
    }
    return new Verdict(unverified).advisedOn(
      findings,
      "an import met the start of a drag",
      "RECOMMENDED (since 1.6): an importText called while a drag starts (from the selection listener diagram-js calls as it activates a move or a palette create) waits until the drag has started and then ends it as it ends any running gesture: nothing throws, the import applies and settles, interaction.active() is false, and the drop applies nothing",
    );
  }
}

export const dragStartCase: ConformanceCase = {
  name: "drag start (recommended, 1.6): an import from the selection listener at the start of a move or a palette create runs once the drag has started, and then ends it",
  run: DragStartCheck.importAtADragsStart,
};

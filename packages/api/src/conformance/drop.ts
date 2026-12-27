import type { CollaborativeModeler } from "../index.js";
import type { CaseOutcome, ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, Verdict, Attempt } from "./support.js";
import {
  HELD_IMPORT_BOUND_MS,
  HeldImport,
  type LegFindings,
  Subscription,
  WindowErrors,
  type GestureStarter,
  type ListenerImportResult,
} from "./user-input.js";

interface DropLeg {
  what: string;
  /** the text, read inside the listener: an echo imports the drop's own document */
  text(modeler: CollaborativeModeler): string;
  expected?: string;
}

/**
 * The drop case: an import from the drop of a gesture.
 */
class DropCheck {
  readonly #harness: ConformanceHarness;
  readonly #kit: HarnessUnderTest;

  constructor(harness: ConformanceHarness) {
    this.#harness = harness;
    this.#kit = HarnessUnderTest.of(harness);
  }

  async #importFromTheDrop(
    modeler: CollaborativeModeler,
    startGesture: GestureStarter,
    leg: DropLeg,
  ): Promise<LegFindings> {
    const subject = ModelerUnderTest.of(modeler);
    const during = `importing ${leg.what} from the change listener of a drop`;
    const findings: string[] = [];
    await this.#kit.importFirstText(modeler);
    // a selection from before the drag: diagram-js restores it once the move has run, on the shapes
    // it held, which an import from the listener removes (#248)
    const selected = modeler.elements?.list()[0]?.id;
    if (selected !== undefined) modeler.elements?.reveal(selected);
    await this.#kit.settle();
    let called:
      | {
          text: string;
          before: string;
          after: string;
          result: Promise<ListenerImportResult>;
        }
      | undefined;
    let settled = false;
    let changesAfterTheImport = 0;
    const unsubscribe = new Subscription(
      modeler.onContentChanged(() => {
        if (settled) changesAfterTheImport += 1;
        if (called !== undefined) return;
        const before = modeler.exportText();
        const text = leg.text(modeler);
        const result = subject.importFromAListener(text, () => {
          settled = true;
        });
        called = { text, before, after: modeler.exportText(), result };
      }),
    );
    const errors = WindowErrors.listen();
    try {
      const held = await startGesture(modeler, "move");
      const thrown = await new Attempt(() => held.drop()).error();
      await this.#kit.settle();
      if (called === undefined) {
        Violation.raise(
          'the drop of a move gesture fired no onContentChanged — the case proves nothing (startGesture(modeler, "move") and drop() move an element through the modeler\'s own pointer handling)',
        );
      }
      const call = called;
      const result = await new HeldImport(call.result).result();
      await this.#kit.settle();
      if (thrown !== undefined) findings.push(`the drop threw ${thrown} while ${during}`);
      findings.push(...errors.findings(`while ${during}`));
      if (result.unsettled) {
        findings.push(
          `${during} did not settle within ${HELD_IMPORT_BOUND_MS / 1000} s of the drop — it waits for something the drop never ends`,
        );
        return { findings, stop: true };
      }
      if (call.after !== call.before) {
        findings.push(
          `${during} replaced the document before the drop had ended (exportText() returned the imported document right after the call)`,
        );
      }
      const expected = leg.expected ?? call.text;
      if (result.rejected !== undefined) {
        findings.push(`${during} rejected: ${result.rejected}`);
      } else if (result.exported !== expected) {
        findings.push(
          `when the Promise of ${during} settled, exportText() did not return the imported document — the Promise settled before the import had run`,
        );
      }
      const out = subject.exportOrFail(`once ${during} had settled`);
      if (result.exported === expected && out !== expected) {
        findings.push(`a step of the drop changed the document after ${during}`);
      }
      if (changesAfterTheImport > 0) {
        findings.push(
          `onContentChanged fired ${changesAfterTheImport}x once ${during} had settled`,
        );
      }
      if (modeler.interaction?.active()) {
        findings.push(`interaction.active() was still true after the drop and ${during}`);
      }
      if (this.#harness.undo && result.rejected === undefined) {
        await this.#harness.undo(modeler);
        await this.#kit.settle();
        if (subject.exportOrFail(`after an undo that followed ${during}`) !== out) {
          findings.push(
            `an undo after ${during} changed the document — the drop's command stayed on the fresh undo history (L4)`,
          );
        }
      }
      unsubscribe.end();
      findings.push(...(await this.#kit.nextMutateAppliesOrFail(modeler, during, during)));
    } finally {
      unsubscribe.end();
      errors.stop();
    }
    return { findings };
  }

  /** the import waits until the drop has ended (#248): 1.6 only RECOMMENDS it */
  async importWaitsForTheDrop(): Promise<CaseOutcome> {
    if (!this.#harness.startGesture) {
      return {
        skipped:
          "startGesture is undefined — that an import from the change listener of a drop waits until the drop has ended (RECOMMENDED since 1.6) was not checked",
      };
    }
    const startGesture = this.#harness.startGesture;
    const second = this.#harness.canonicalTexts[1];
    const findings: string[] = [];
    const modeler = await this.#harness.create();
    const subject = ModelerUnderTest.of(modeler);
    try {
      const legs: DropLeg[] = [];
      if (second !== undefined) {
        await subject.importOrFail(second, "importText(canonicalTexts[1]) rejected");
        legs.push({
          what: "a different document (canonicalTexts[1])",
          text: () => second,
          expected: subject.exportOrFail("after importing canonicalTexts[1]"),
        });
      }
      legs.push({
        what: "the drop's own document (an echo)",
        text: (modeler) => modeler.exportText(),
      });
      for (const leg of legs) {
        const outcome = await this.#importFromTheDrop(modeler, startGesture, leg);
        findings.push(...outcome.findings);
        if (outcome.stop) break;
      }
      return new Verdict([
        ...this.#kit.oneTextOnly("an import from the change listener of a drop"),
        ...(modeler.elements
          ? []
          : [
              "the modeler exposes no elements surface (optional) — the drop ran without a selection from before the drag",
            ]),
      ]).advisedOn(
        findings,
        "an import met a running drop",
        "RECOMMENDED (since 1.6): an importText called during a running drop (from onContentChanged, a selection held from before the drag) waits until the drop has ended, so no step of the drop meets a replaced document, and its Promise settles once the import has run",
      );
    } finally {
      modeler.destroy();
    }
  }
}

export const dropCase: ConformanceCase = {
  name: "drop (recommended, 1.6): an import from the change listener of a drop waits until the drop has ended, and its Promise settles after the import",
  run: (harness) => new DropCheck(harness).importWaitsForTheDrop(),
};

import type { CollaborativeModeler } from "../index.js";
import type { ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Attempt, JsonSnapshot } from "./support.js";
import {
  HELD_IMPORT_BOUND_MS,
  HeldImport,
  Subscription,
  WindowErrors,
  type ActionLegFindings,
  type ListenerImportResult,
} from "./user-input.js";

const TWO_IMPORTS =
  "two imports, the document from before mutate from the change listener of its command and an echo of the command's document called once the command had returned";
const NO_CALL_ORDER = "the call order of two imports was not checked";
const NO_CALL_ORDER_WHILE_WAITING =
  "that imports keep their call order while the first still waits was not checked";

/** How the two imports of the call-order leg settled. */
interface TwoImportsSettled {
  /** the first import replaced the document inside the change listener that called it */
  readonly replacedInTheListener: boolean;
  readonly rejected: string | undefined;
  readonly settledInOrder: readonly string[];
}

/**
 * The user action case's leg of two imports around a command: the first from the change listener of
 * `mutate`'s command, the second once the command has returned. Both must run in the order they
 * were called.
 */
export class CallOrderLeg {
  constructor(
    private readonly harness: ConformanceHarness,
    private readonly modeler: CollaborativeModeler,
  ) {}

  /** the two imports as one, bounded: rejected where either rejects */
  static #bothSettled(
    first: Promise<ListenerImportResult>,
    second: Promise<ListenerImportResult>,
  ): Promise<ListenerImportResult> {
    return new HeldImport(
      Promise.all([first, second]).then(([firstImport, secondImport]) => ({
        rejected: firstImport.rejected ?? secondImport.rejected,
      })),
    ).result();
  }

  /** what the two imports' settling tells of their call order */
  static #callOrderFindings(
    { replacedInTheListener, rejected, settledInOrder }: TwoImportsSettled,
    during: string,
  ): string[] {
    const findings: string[] = [];
    if (replacedInTheListener) {
      findings.push(
        `${during}: the first ran before the command had finished (the importText call in the change listener replaced the document at once)`,
      );
    }
    if (rejected !== undefined) findings.push(`${during}: one rejected: ${rejected}`);
    if (!new JsonSnapshot(settledInOrder).sameAs(["the document from before", "the echo"])) {
      findings.push(
        `${during} settled in the order ${JSON.stringify(settledInOrder)}, not in the order they were called`,
      );
    }
    return findings;
  }

  /**
   * two imports: the first from the change listener of `mutate`'s command, with the document from
   * before the command, and the second with an echo of the command's document, called as soon as
   * `mutate` has returned (or a microtask after that listener, where `mutate` returns before its
   * command has run). The export tells whether the first still waits when the second is called, and
   * in which order they ran
   */
  async findings(): Promise<ActionLegFindings> {
    const { harness, modeler } = this;
    const kit = HarnessUnderTest.of(harness);
    const subject = ModelerUnderTest.of(modeler);
    await kit.importFirstText(modeler);
    await kit.settle();
    const text = subject.exportOrFail("before mutate");
    const during = TWO_IMPORTS;
    const findings: string[] = [];
    const settledInOrder: string[] = [];
    let echo: string | undefined;
    let first: Promise<ListenerImportResult> | undefined;
    let second: Promise<ListenerImportResult> | undefined;
    let replacedInTheListener = false;
    let firstHadRun = false;
    let settled = false;
    let changesAfterTheImports = 0;
    const callTheSecond = (): void => {
      if (echo === undefined || first === undefined || second !== undefined) return;
      firstHadRun = subject.exportedNow() === text;
      second = subject.importFromAListener(echo, () => settledInOrder.push("the echo"));
    };
    const offChanges = new Subscription(
      modeler.onContentChanged(() => {
        if (settled) changesAfterTheImports += 1;
        if (first !== undefined) return;
        const now = subject.exportedNow();
        if (now === undefined || now === text) return;
        echo = now;
        first = subject.importFromAListener(text, () =>
          settledInOrder.push("the document from before"),
        );
        replacedInTheListener = subject.exportedNow() !== now;
        void Promise.resolve().then(callTheSecond);
      }),
    );
    const errors = WindowErrors.listen();
    try {
      const mutating = new Attempt(() => harness.mutate(modeler)).error();
      callTheSecond();
      const thrown = await mutating;
      await kit.settle();
      if (first === undefined || second === undefined) {
        return {
          findings,
          unverified: `mutate fired no onContentChanged whose export differed from the document before it — ${NO_CALL_ORDER}`,
        };
      }
      const both = await CallOrderLeg.#bothSettled(first, second);
      settled = true;
      await kit.settle();
      if (thrown !== undefined) findings.push(`mutate threw ${thrown} during ${during}`);
      findings.push(...errors.findings(`around ${during}`));
      if (both.unsettled) {
        findings.push(
          `${during} had not settled ${HELD_IMPORT_BOUND_MS / 1000} s later — they wait for something the command never ends`,
        );
        return { findings, stop: true };
      }
      findings.push(
        ...CallOrderLeg.#callOrderFindings(
          { replacedInTheListener, rejected: both.rejected, settledInOrder },
          during,
        ),
      );
      const out = subject.exportedNow();
      if (out === undefined) {
        findings.push(`exportText() threw once ${during} had settled`);
        return { findings };
      }
      if (both.rejected === undefined && out === text) {
        findings.push(
          `${during} did not keep their call order: once both had settled, exportText() returned the document called first, so the echo called second ran before it or not at all`,
        );
      }
      if (changesAfterTheImports > 0) {
        findings.push(
          `onContentChanged fired ${changesAfterTheImports}x once ${during} had settled`,
        );
      }
      offChanges.end();
      if (both.rejected === undefined) {
        findings.push(...(await kit.undoAfterTheImport(modeler, out, during, "the command")));
      }
    } finally {
      offChanges.end();
      errors.stop();
    }
    findings.push(...(await kit.nextMutateApplies(modeler, during)));
    return {
      findings,
      ...(firstHadRun && !replacedInTheListener
        ? {
            unverified: `the import from the change listener of mutate had already run when the second import was called — ${NO_CALL_ORDER_WHILE_WAITING}`,
          }
        : {}),
    };
  }
}

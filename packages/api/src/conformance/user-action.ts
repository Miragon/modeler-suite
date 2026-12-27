import type { CollaborativeModeler, ElementsSurface } from "../index.js";
import type { CaseOutcome, ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { CallOrderLeg } from "./call-order.js";
import { attachedHosts } from "./hosts.js";
import { Verdict, type Focusable, Attempt } from "./support.js";
import {
  HELD_IMPORT_BOUND_MS,
  HeldImport,
  Subscription,
  WindowErrors,
  type ImportedLeg,
  type ListenerImportResult,
  type ActionLegFindings,
} from "./user-input.js";

const USER_ACTION_WITHOUT_DOM =
  "no DOM — a delete and the redo of a delete were not checked (both press Delete on the focused canvas: run the kit in a browser, the modeler mounted into attachedHost())";

const NO_DELETE = "a delete and the redo of a delete were not checked";

/** What the case saw of an import from the selection listener while the action ran. */
interface ListenerImportTiming {
  /** the import replaced the document inside the listener that called it */
  readonly replacedInTheListener: boolean;
  /** the listener had called the import when the action returned */
  readonly heardRightAfter: boolean;
  /** `exportText()` as soon as the action had returned */
  readonly exportRightAfter: string | undefined;
}

/** A modeler mounted on a canvas the case presses keys on, with the elements it selects. */
interface CanvasMount {
  readonly modeler: CollaborativeModeler;
  readonly elements: ElementsSurface;
  readonly canvas: Element;
}

/**
 * The user action case: an import from a selection listener, and the user's commands an import
 * waits for.
 */
class UserActionCheck {
  readonly #harness: ConformanceHarness;
  readonly #kit: HarnessUnderTest;

  constructor(harness: ConformanceHarness) {
    this.#harness = harness;
    this.#kit = HarnessUnderTest.of(harness);
  }

  static #pressOn(canvas: Element, key: string): void {
    const view = canvas.ownerDocument.defaultView ?? window;
    const init = { key, code: key, bubbles: true, cancelable: true, composed: true };
    canvas.dispatchEvent(new view.KeyboardEvent("keydown", init));
    canvas.dispatchEvent(new view.KeyboardEvent("keyup", init));
  }

  static #focusTheCanvas(canvas: Element): string | undefined {
    (canvas as Focusable).focus({ preventScroll: true });
    return canvas.ownerDocument.activeElement === canvas
      ? undefined
      : `the canvas did not take the focus — ${NO_DELETE}`;
  }

  /**
   * imports the document a leg imports later, for the oracle: the modeler's OWN export of it (a
   * non-canonical one fails L2). A session's own export is no oracle: a renderer may list an
   * element created in the session elsewhere than the export after importing that text does
   */
  async #theDocumentToImport(modeler: CollaborativeModeler): Promise<ImportedDocument> {
    const subject = ModelerUnderTest.of(modeler);
    const [leg = { text: this.#kit.firstText(), what: "canonicalTexts[0]" }] =
      this.#kit.importedLegs();
    await subject.importOrFail(leg.text, `importText(${leg.what}) rejected`);
    return { ...leg, expected: subject.exportOrFail(`after importing ${leg.what}`) };
  }

  /** whether the import from the selection listener ran before the action had finished */
  static #ranInsideTheAction(
    { replacedInTheListener, heardRightAfter, exportRightAfter }: ListenerImportTiming,
    leg: ActionLeg,
    during: string,
  ): string[] {
    const findings: string[] = [];
    const expected = leg.imported.expected;
    if (replacedInTheListener) {
      findings.push(
        `${during} ran before the action had finished (the importText call in the listener replaced the document at once)`,
      );
    } else if (heardRightAfter && leg.left !== expected && exportRightAfter === expected) {
      // the listener heard the action while it ran, and the action alone leaves another document,
      // so an export that already shows the imported one means a later step of the action ran it
      findings.push(
        `${during} ran before the action had finished (exportText() returned the imported document as soon as the action had returned)`,
      );
    }
    return findings;
  }

  async #importFromTheSelectionListener(
    modeler: CollaborativeModeler,
    elements: ElementsSurface,
    leg: ActionLeg,
  ): Promise<ActionLegFindings> {
    const subject = ModelerUnderTest.of(modeler);
    const { text, expected } = leg.imported;
    const during = `importing ${leg.imported.what} from the selection listener during ${leg.what}`;
    const findings: string[] = [];
    let result: Promise<ListenerImportResult> | undefined;
    let replacedInTheListener = false;
    let settled = false;
    let changesAfterTheImport = 0;
    const offSelection = new Subscription(
      elements.onSelection(() => {
        if (result !== undefined) return;
        const atTheCall = subject.exportedNow();
        result = subject.importFromAListener(text, () => {
          settled = true;
        });
        replacedInTheListener = subject.exportedNow() !== atTheCall;
      }),
    );
    const offChanges = new Subscription(
      modeler.onContentChanged(() => {
        if (settled) changesAfterTheImport += 1;
      }),
    );
    const errors = WindowErrors.listen();
    try {
      let heardRightAfter = false;
      let exportRightAfter: string | undefined;
      const thrown = await new Attempt(async () => {
        const acting = leg.act();
        heardRightAfter = result !== undefined;
        exportRightAfter = subject.exportedNow();
        await acting;
      }).error();
      if (result === undefined) {
        return {
          findings,
          unverified: `the selection listener heard nothing during ${leg.what}${thrown === undefined ? "" : `, which threw ${thrown}`} — that an import from it waits until the action has finished was not checked`,
        };
      }
      const outcome = await new HeldImport(result).result();
      await this.#kit.settle();
      if (thrown !== undefined) {
        findings.push(
          `${leg.what} threw ${thrown} once its selection listener had called importText(${leg.imported.what})`,
        );
      }
      findings.push(...errors.findings(`around ${during}`));
      if (outcome.unsettled) {
        findings.push(
          `${during} had not settled ${HELD_IMPORT_BOUND_MS / 1000} s later — it waits for something the action never ends`,
        );
        return { findings, stop: true };
      }
      findings.push(
        ...UserActionCheck.#ranInsideTheAction(
          { replacedInTheListener, heardRightAfter, exportRightAfter },
          leg,
          during,
        ),
      );
      if (outcome.rejected !== undefined) {
        findings.push(`${during} rejected: ${outcome.rejected}`);
      } else if (outcome.exported !== expected) {
        findings.push(
          `when the Promise of ${during} settled, exportText() did not return the imported document — the Promise settled before the import had run, or the action went on and changed the imported document`,
        );
      }
      const out = subject.exportedNow();
      if (out === undefined) {
        findings.push(`exportText() threw once ${during} had settled`);
        return { findings };
      }
      if (outcome.exported === expected && out !== expected) {
        findings.push(`a step of ${leg.what} changed the document after ${during}`);
      }
      if (changesAfterTheImport > 0) {
        findings.push(
          `onContentChanged fired ${changesAfterTheImport}x once ${during} had settled`,
        );
      }
      offChanges.end();
      if (outcome.rejected === undefined) {
        findings.push(...(await this.#kit.undoAfterTheImport(modeler, out, during, "the action")));
      }
    } finally {
      offSelection.end();
      offChanges.end();
      errors.stop();
    }
    findings.push(...(await this.#kit.nextMutateApplies(modeler, during)));
    return { findings };
  }

  async #revealTheFirstElement(
    modeler: CollaborativeModeler,
    elements: ElementsSurface,
  ): Promise<string | ActionLegFindings> {
    await this.#kit.importFirstText(modeler);
    await this.#kit.settle();
    const target = elements.list()[0]?.id;
    if (target === undefined) {
      return {
        findings: [],
        unverified: `elements.list() reports no element after importing canonicalTexts[0] — ${NO_DELETE}`,
      };
    }
    elements.reveal(target);
    await this.#kit.settle();
    return target;
  }

  /**
   * Delete, or Backspace where Delete does nothing, on the focused canvas with `target` revealed:
   * the key that deleted it and the document the delete left, or why the case cannot delete it
   */
  async #deleteWithAKey(
    modeler: CollaborativeModeler,
    canvas: Element,
    target: string,
  ): Promise<{ key: string; left: string } | ActionLegFindings> {
    const subject = ModelerUnderTest.of(modeler);
    const unfocused = UserActionCheck.#focusTheCanvas(canvas);
    if (unfocused !== undefined) return { findings: [], unverified: unfocused };
    const before = subject.exportOrFail(`with '${target}' revealed`);
    for (const key of ["Delete", "Backspace"]) {
      UserActionCheck.#pressOn(canvas, key);
      await this.#kit.settle();
      const left = subject.exportOrFail(`after ${key} on the focused canvas`);
      if (left !== before) return { key, left };
    }
    return {
      findings: [],
      unverified: `Delete and Backspace on the focused canvas left the revealed element '${target}' in place — ${NO_DELETE}`,
    };
  }

  /**
   * the revealed first element of `canonicalTexts[0]`, deleted with Delete on the focused canvas. A
   * delete on its own comes first: the document it leaves tells an import that ran inside the
   * delete from the delete itself, also where the imported document is what the delete leaves
   */
  async #deleteOfASelectedElement({
    modeler,
    elements,
    canvas,
  }: CanvasMount): Promise<ActionLegFindings> {
    const imported = await this.#theDocumentToImport(modeler);
    const first = await this.#revealTheFirstElement(modeler, elements);
    if (typeof first !== "string") return first;
    const alone = await this.#deleteWithAKey(modeler, canvas, first);
    if (!("key" in alone)) return alone;
    const target = await this.#revealTheFirstElement(modeler, elements);
    if (typeof target !== "string") return target;
    const unfocused = UserActionCheck.#focusTheCanvas(canvas);
    if (unfocused !== undefined) return { findings: [], unverified: unfocused };
    return this.#importFromTheSelectionListener(modeler, elements, {
      what: `a delete of the selected element '${target}' (${alone.key} on the focused canvas)`,
      imported,
      left: alone.left,
      act: () => {
        UserActionCheck.#pressOn(canvas, alone.key);
      },
    });
  }

  async #undoOfASelectedCreate(
    modeler: CollaborativeModeler,
    elements: ElementsSurface,
    undo: NonNullable<ConformanceHarness["undo"]>,
  ): Promise<ActionLegFindings> {
    const imported = await this.#theDocumentToImport(modeler);
    await this.#kit.importFirstText(modeler);
    await this.#kit.settle();
    const left = ModelerUnderTest.of(modeler).exportOrFail("before mutate");
    const listed = new Set(elements.list().map((element) => element.id));
    await this.#harness.mutate(modeler);
    await this.#kit.settle();
    const created = elements.list().find((element) => !listed.has(element.id))?.id;
    if (created === undefined || !elements.reveal(created)) {
      return {
        findings: [],
        unverified:
          "elements.list() reports no new element after mutate that reveal() selects — an undo was not checked",
      };
    }
    await this.#kit.settle();
    return this.#importFromTheSelectionListener(modeler, elements, {
      what: `an undo of the create of the selected element '${created}'`,
      imported,
      left,
      act: () => undo(modeler),
    });
  }

  async #redoOfADelete(
    { modeler, elements, canvas }: CanvasMount,
    undo: NonNullable<ConformanceHarness["undo"]>,
    redo: NonNullable<ConformanceHarness["redo"]>,
  ): Promise<ActionLegFindings> {
    const imported = await this.#theDocumentToImport(modeler);
    const target = await this.#revealTheFirstElement(modeler, elements);
    if (typeof target !== "string") return target;
    const deleted = await this.#deleteWithAKey(modeler, canvas, target);
    if (!("key" in deleted)) return deleted;
    await undo(modeler);
    await this.#kit.settle();
    // the element back under its id is all the redo needs: the contract leaves the undone
    // document's bytes to the modeler (an element may come back elsewhere in the text)
    if (!elements.reveal(target)) {
      return {
        findings: [],
        unverified: `an undo of the delete of '${target}' did not bring it back for reveal() — the redo of a delete was not checked`,
      };
    }
    await this.#kit.settle();
    return this.#importFromTheSelectionListener(modeler, elements, {
      what: `a redo of the delete of the selected element '${target}'`,
      imported,
      left: deleted.left,
      act: () => redo(modeler),
    });
  }

  async importWaitsForTheUsersCommand(): Promise<CaseOutcome> {
    const findings: string[] = [];
    const unverified = this.#kit.oneTextOnly(
      "an import from the selection listener during a command",
    );
    let stopped = false;
    /** each leg on an instance of its own: one whose import ran inside the action may be left broken */
    const onAFreshInstance = async (
      leg: (modeler: CollaborativeModeler, firstSerial: number) => Promise<ActionLegFindings>,
    ): Promise<void> => {
      if (stopped) return;
      const firstSerial = attachedHosts.nextSerial();
      const modeler = await this.#harness.create();
      try {
        const outcome = await leg(modeler, firstSerial);
        findings.push(...outcome.findings);
        if (outcome.unverified !== undefined) unverified.push(outcome.unverified);
        stopped = outcome.stop === true;
      } finally {
        modeler.destroy();
      }
    };
    const noElements: ActionLegFindings = {
      findings: [],
      unverified:
        "the modeler exposes no elements surface (optional) — imports from the selection listener during a delete, an undo and a redo were not checked",
    };
    const onTheCanvas =
      (leg: (mount: CanvasMount) => Promise<ActionLegFindings>) =>
      async (modeler: CollaborativeModeler, firstSerial: number): Promise<ActionLegFindings> => {
        const elements = modeler.elements;
        if (!elements) return noElements;
        await this.#kit.importFirstText(modeler);
        const mount = this.#kit.mountedCanvas(modeler, "modeler", firstSerial, NO_DELETE);
        if (typeof mount === "string") return { findings: [], unverified: mount };
        return leg({ modeler, elements, canvas: mount.canvas });
      };
    const { undo, redo } = this.#harness;
    const withoutDom = typeof document === "undefined";
    if (withoutDom) unverified.push(USER_ACTION_WITHOUT_DOM);
    else {
      await onAFreshInstance(onTheCanvas((mount) => this.#deleteOfASelectedElement(mount)));
    }
    if (undo) {
      await onAFreshInstance((modeler) =>
        modeler.elements
          ? this.#undoOfASelectedCreate(modeler, modeler.elements, undo)
          : Promise.resolve(noElements),
      );
    } else {
      unverified.push("undo is undefined — an undo and the redo of a delete were not checked");
    }
    if (undo && redo && !withoutDom) {
      await onAFreshInstance(onTheCanvas((mount) => this.#redoOfADelete(mount, undo, redo)));
    } else if (undo && !redo) {
      unverified.push("redo is undefined — the redo of a delete was not checked");
    }
    await onAFreshInstance((modeler) => new CallOrderLeg(this.#harness, modeler).findings());
    return new Verdict([...new Set(unverified)]).advisedOn(
      findings,
      "an import met the user's running command",
      "RECOMMENDED (since 1.6): an importText called during a running user action (from the selection listener of a delete, an undo or a redo, from the change listener of a command) waits until the action has finished and settles after that import, and imports keep their call order, also one called once the action has returned while an earlier one still waits",
    );
  }
}

interface ImportedDocument extends ImportedLeg {
  expected: string;
}

interface ActionLeg {
  what: string;
  imported: ImportedDocument;
  /**
   * the document the action leaves without an import: where it is the imported one, the export
   * right after the action cannot tell an import inside the action from the action itself
   */
  left: string;
  /** runs the action, whose synchronous part has run when it returns */
  act(): Promise<void> | void;
}

export const userActionCase: ConformanceCase = {
  name: "user action (recommended, 1.6): an import from the selection listener of a delete, an undo or a redo waits until the command has finished, and imports keep their call order",
  run: (harness) => new UserActionCheck(harness).importWaitsForTheUsersCommand(),
};

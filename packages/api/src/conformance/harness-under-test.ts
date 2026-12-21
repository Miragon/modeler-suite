import type { CollaborativeModeler } from "../index.js";
import type { ConformanceHarness, GestureKind, InteractionState, UserMutation } from "./harness.js";
import { attachedHosts, type HostSearch } from "./hosts.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, type KeyedInstance, Attempt } from "./support.js";
import {
  type BoundedOutcome,
  HeldImport,
  type ImportedLeg,
  type GestureStarter,
} from "./user-input.js";

const CANVAS_SELECTOR = "svg[tabindex]";

interface MountedCanvas {
  readonly canvas: Element;
  readonly host: HTMLElement;
  readonly wrapper: HTMLElement;
}

/**
 * The harness a modeler hands the kit, with the steps every case takes on it: the canonical texts a
 * case starts from, settling, counting change events and the proofs a case stands on. A case makes
 * one from the harness its `run` gets.
 */
export class HarnessUnderTest {
  private constructor(private readonly harness: ConformanceHarness) {}

  static of(harness: ConformanceHarness): HarnessUnderTest {
    return new HarnessUnderTest(harness);
  }

  firstText(): string {
    return this.harness.canonicalTexts[0] ?? "";
  }

  secondText(): string {
    return this.harness.canonicalTexts[1] ?? this.harness.canonicalTexts[0] ?? "";
  }

  settle(): Promise<void> {
    const settle = this.harness.settle ?? HarnessUnderTest.defaultSettle;
    return settle();
  }

  /**
   * count invocations of onContentChanged around an action — settle-aware, so debounced engines
   * neither hide an echo nor fail a legitimate event; the export seen INSIDE the last delivery is
   * returned too (L3's ordering rule)
   */
  async changeEvents(
    modeler: CollaborativeModeler,
    action: () => Promise<void> | void,
  ): Promise<{ calls: number; exportAtEmit: string | undefined }> {
    let calls = 0;
    let exportAtEmit: string | undefined;
    const off = modeler.onContentChanged(() => {
      calls += 1;
      exportAtEmit = modeler.exportText();
    });
    try {
      await action();
      await this.settle();
    } finally {
      off();
    }
    return { calls, exportAtEmit };
  }

  importFirstText(
    modeler: CollaborativeModeler,
    failure = "importText(canonicalTexts[0]) rejected",
  ): Promise<void> {
    return ModelerUnderTest.of(modeler).importOrFail(this.firstText(), failure);
  }

  /**
   * import the first canonical text that renders at least one element (an empty document has no
   * fitted view — renderers leave the viewport alone), and return it; without an elements surface
   * the first text is used
   */
  async importContentText(modeler: CollaborativeModeler): Promise<string> {
    for (const text of this.harness.canonicalTexts) {
      await modeler.importText(text);
      if (!modeler.elements || modeler.elements.list().length > 0) return text;
    }
    Violation.raise(
      "L5 needs a canonical text that renders at least one element — an empty document has no fitted view",
    );
  }

  async foreignRoundTrips(modeler: CollaborativeModeler, who: string): Promise<void> {
    const subject = ModelerUnderTest.of(modeler);
    for (const { text, mustSurvive } of this.harness.foreignTexts ?? []) {
      if (mustSurvive.length === 0)
        Violation.raise("a foreignTexts entry must name at least one fragment in mustSurvive");
      await modeler.importText(text); // warnings allowed — a throw is the violation
      const first = subject.exportOrFail(`${who}after importing a document with foreign content`);
      for (const fragment of mustSurvive) {
        if (!first.includes(fragment))
          Violation.raise(
            `${who}foreign content was dropped on import → export: '${fragment}' is missing`,
          );
      }
      await modeler.importText(first);
      const second = subject.exportOrFail(
        `${who}after re-importing its own export of foreign content`,
      );
      if (second !== first)
        Violation.raise(
          `${who}foreign content did not survive a second import → export round-trip`,
        );
    }
  }

  /**
   * the attachedHost() that holds the element `canvasElement` names for `modeler`, or else the one
   * still in the document made at or after `firstSerial` in which `lookFor` finds an element
   */
  hostMadeSince(
    modeler: CollaborativeModeler,
    firstSerial: number,
    lookFor: (host: HTMLElement) => Element | null,
  ): HostSearch {
    if (this.harness.canvasElement) {
      const named = this.harness.canvasElement(modeler);
      if (!named) return { kind: "unnamed" };
      const mount = attachedHosts.holding(named);
      return mount === undefined ? { kind: "outside" } : { kind: "found", mount, element: named };
    }
    const made = attachedHosts.madeSince(firstSerial, lookFor);
    const [only] = made;
    return only !== undefined && made.length === 1
      ? { kind: "found", ...only }
      : { kind: "not-one", count: made.length };
  }

  /**
   * the canvas of an instance made after `firstSerial`: the element `canvasElement` names, or else
   * the focusable `<svg>` in the one attachedHost() made since; a string says why the kit cannot
   * tell, ending in what `unverified` names
   */
  mountedCanvas(
    modeler: CollaborativeModeler,
    instance: KeyedInstance,
    firstSerial: number,
    unverified = "keys were not verified",
  ): MountedCanvas | string {
    const search = this.hostMadeSince(modeler, firstSerial, (host) =>
      host.querySelector(CANVAS_SELECTOR),
    );
    switch (search.kind) {
      case "found":
        return { canvas: search.element, host: search.mount.host, wrapper: search.mount.wrapper };
      case "unnamed":
        return `canvasElement() names no canvas for the ${instance}; ${unverified}`;
      case "outside":
        return `the canvas canvasElement() names for the ${instance} lies in no attachedHost() — the kit puts host controls into that host and hides it; ${unverified}`;
    }
    const made = instance === "modeler" ? "create()" : "createReadonly()";
    return search.count === 0
      ? `${made} mounted the ${instance} into no attachedHost() that holds a focusable <svg> (one with a tabindex, diagram-js's canvas) — mount into one, or name the canvas with canvasElement; ${unverified}`
      : `${made} made ${search.count} attachedHost() elements that hold a focusable <svg> — the kit cannot tell which one is the ${instance}'s canvas (run the cases one after another, or name the canvas with canvasElement); ${unverified}`;
  }

  /**
   * opens the harness's interaction and reads it back; an `interactionState` that reports none
   * fails, since the case would prove nothing
   */
  async openAndRead(
    modeler: CollaborativeModeler,
    openInteraction: NonNullable<ConformanceHarness["openInteraction"]>,
  ): Promise<InteractionState | undefined> {
    await openInteraction(modeler);
    await this.settle();
    const opened = this.harness.interactionState?.(modeler);
    if (this.harness.interactionState && opened === undefined) {
      Violation.raise(
        "interactionState reports no interaction after openInteraction — the case proves nothing",
      );
    }
    return opened;
  }

  async importWhileHeld(
    modeler: CollaborativeModeler,
    text: string,
    onResolve: () => void = () => undefined,
  ): Promise<{ calls: number; importing: Promise<unknown>; outcome: BoundedOutcome }> {
    let importing: Promise<unknown> = Promise.resolve();
    let outcome: BoundedOutcome = {};
    const { calls } = await this.changeEvents(modeler, async () => {
      importing = modeler.importText(text).then(onResolve);
      outcome = await new HeldImport(importing).settled();
    });
    return { calls, importing, outcome };
  }

  /** the mutations the total export cases export after: `mutate` and every config mutation */
  userMutations(): UserMutation[] {
    return [
      { name: "mutate (element command)", run: (modeler) => this.harness.mutate(modeler) },
      ...(this.harness.configMutations ?? []),
    ];
  }

  /** a different document, which usually removes what the user holds, then the same one again */
  importedLegs(): ImportedLeg[] {
    const second = this.harness.canonicalTexts[1];
    return [
      ...(second === undefined
        ? []
        : [{ text: second, what: "a different document (canonicalTexts[1])" }]),
      { text: this.firstText(), what: "the same document (canonicalTexts[0])" },
    ];
  }

  oneTextOnly(what: string): string[] {
    return this.harness.canonicalTexts[1] === undefined
      ? [
          `canonicalTexts holds one text — ${what} of a DIFFERENT document was not checked (add a second canonical text)`,
        ]
      : [];
  }

  /**
   * the proof the gesture cases stand on: a drop the modeler still runs changes the document.
   * Without it, a drop after an import that applied nothing could be a gesture the import cancelled
   * as well as a harness whose drop never lands
   */
  async expectDropApplies(
    modeler: CollaborativeModeler,
    startGesture: GestureStarter,
    kind: GestureKind,
  ): Promise<void> {
    const subject = ModelerUnderTest.of(modeler);
    await this.importFirstText(modeler);
    await this.settle();
    const doc = subject.exportOrFail("after importing canonicalTexts[0]");
    const held = await startGesture(modeler, kind);
    await held.drop();
    await this.settle();
    if (subject.exportOrFail(`after startGesture(modeler, "${kind}") and its drop`) === doc) {
      Violation.raise(
        `startGesture(modeler, "${kind}") and drop() left the document as it was — the case proves nothing (drop() releases the gesture where it applies, so a drop the modeler still runs changes the document)`,
      );
    }
  }

  /**
   * the next `mutate` changes the document, and an undo brings it back: no action left anything
   * half done
   */
  async nextMutateApplies(modeler: CollaborativeModeler, after: string): Promise<string[]> {
    const subject = ModelerUnderTest.of(modeler);
    const before = subject.exportedNow();
    if (before === undefined) return [`exportText() threw after ${after}`];
    let thrown: string | undefined;
    const next = await this.changeEvents(modeler, async () => {
      thrown = await new Attempt(() => this.harness.mutate(modeler)).error();
    });
    if (thrown !== undefined) return [`the next mutate after ${after} threw ${thrown}`];
    if (next.calls === 0 || subject.exportedNow() === before) {
      return [`the next mutate after ${after} did not apply (wedged)`];
    }
    const undo = this.harness.undo;
    if (!undo) return [];
    const undoThrown = await new Attempt(() => undo(modeler)).error();
    await this.settle();
    if (undoThrown !== undefined) {
      return [`an undo of the next mutate after ${after} threw ${undoThrown}`];
    }
    return subject.exportedNow() === before
      ? []
      : [`an undo of the next mutate after ${after} did not bring the document back (wedged)`];
  }

  /**
   * the next `mutate` changes the document, where a throw of `mutate` or of `exportText()` fails
   * the case, as the gesture, the pan and the drop case hold it: `exportedAfter` names the step in
   * the failure, `after` in the finding
   */
  async nextMutateAppliesOrFail(
    modeler: CollaborativeModeler,
    exportedAfter: string,
    after: string,
  ): Promise<string[]> {
    const subject = ModelerUnderTest.of(modeler);
    const before = subject.exportOrFail(`before the next mutate after ${exportedAfter}`);
    const next = await this.changeEvents(modeler, () => this.harness.mutate(modeler));
    return next.calls === 0 ||
      subject.exportOrFail(`after the next mutate after ${exportedAfter}`) === before
      ? [`the next mutate after ${after} did not apply (wedged)`]
      : [];
  }

  async undoAfterTheImport(
    modeler: CollaborativeModeler,
    imported: string,
    after: string,
    what: string,
  ): Promise<string[]> {
    const undo = this.harness.undo;
    if (!undo) return [];
    const thrown = await new Attempt(() => undo(modeler)).error();
    await this.settle();
    if (thrown !== undefined) return [`an undo after ${after} threw ${thrown}`];
    return ModelerUnderTest.of(modeler).exportedNow() === imported
      ? []
      : [
          `an undo after ${after} changed the document — ${what} stayed on the fresh undo history (L4)`,
        ];
  }

  private static defaultSettle(): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, 0));
  }
}

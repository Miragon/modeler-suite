import type { CollaborativeModeler, InteractionSurface } from "../index.js";
import type { CaseOutcome, ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, Attempt } from "./support.js";
import {
  GESTURE_KINDS,
  WindowErrors,
  type InteractionWatch,
  type GestureStarter,
} from "./user-input.js";

/**
 * The interaction case: the interaction state follows the gestures, and nothing reaches a listener
 * after a destroy.
 */
class InteractionCheck {
  readonly #harness: ConformanceHarness;
  readonly #kit: HarnessUnderTest;

  constructor(harness: ConformanceHarness) {
    this.#harness = harness;
    this.#kit = HarnessUnderTest.of(harness);
  }

  /** every rule is stated by the contract, so each one fails */
  async interactionFollowsGestures(): Promise<CaseOutcome | void> {
    const others: CollaborativeModeler[] = [];
    const modeler = await this.#harness.create();
    try {
      const interaction = modeler.interaction;
      if (!interaction) {
        return {
          skipped: "the modeler exposes no interaction surface (optional, 1.5) — nothing to verify",
        };
      }
      if (!this.#harness.startGesture) {
        return {
          skipped:
            "startGesture is undefined — that interaction.active() follows every gesture was not verified",
        };
      }
      const startGesture = this.#harness.startGesture;
      if (interaction.active())
        Violation.raise("interaction.active() is true before the first import");
      await this.#kit.importFirstText(modeler);
      await this.#kit.settle();
      if (interaction.active())
        Violation.raise("interaction.active() is true at rest after an import");
      const watch = ModelerUnderTest.of(modeler).watchInteraction();
      if (!watch) Violation.raise("the interaction surface went away");
      for (const kind of GESTURE_KINDS) {
        for (const end of ["drop", "cancel"] as const) {
          await this.#kit.importFirstText(modeler);
          await this.#kit.settle();
          const mark = watch.delivered.length;
          const since = (): string => JSON.stringify(watch.delivered.slice(mark));
          const held = await startGesture(modeler, kind);
          if (!interaction.active()) {
            Violation.raise(`interaction.active() is false while a ${kind} gesture is held`);
          }
          if (since() !== "[true]") {
            Violation.raise(
              `interaction.onChange delivered ${since()} when a ${kind} gesture started — once true`,
            );
          }
          await held[end]();
          if (interaction.active()) {
            Violation.raise(
              `interaction.active() is still true after the ${end} of a ${kind} gesture`,
            );
          }
          await this.#kit.settle();
          if (since() !== "[true,false]") {
            Violation.raise(
              `interaction.onChange delivered ${since()} from the start of a ${kind} gesture to its ${end} — once true, then once false`,
            );
          }
        }
      }
      if (watch.mismatches > 0) {
        Violation.raise(
          `inside an interaction.onChange listener active() returned another value than the listener got (${watch.mismatches}x) — it already returns the new value there`,
        );
      }
      const late: boolean[] = [];
      const unsubscribe = interaction.onChange((active) => late.push(active));
      unsubscribe();
      await this.#kit.importFirstText(modeler);
      const held = await startGesture(modeler, "move");
      await held.cancel();
      await this.#kit.settle();
      if (late.length > 0) Violation.raise("interaction.onChange delivered after its unsubscribe");
      const armedToolUnverified = await this.#armedToolIsNoGesture(modeler, interaction, watch);
      await this.#nothingDeliveredAfterADestroy(startGesture);
      const later = await this.#laterListenerAfterADestroy(startGesture);
      if (later.length > 0) {
        Violation.raise(
          `interaction.onChange delivered ${JSON.stringify(later)} to a later listener once an earlier listener of the same delivery had called destroy() at the start of a move — nothing is called after destroy()`,
        );
      }
      await this.#viewerHoldsNoGesture(others);
      if (armedToolUnverified !== undefined) return { skipped: armedToolUnverified };
    } finally {
      modeler.destroy();
      for (const other of others) other.destroy();
    }
  }

  /**
   * a palette tool that is only armed is no gesture, also across an import; returns why that was
   * not verified
   */
  async #armedToolIsNoGesture(
    modeler: CollaborativeModeler,
    interaction: InteractionSurface,
    watch: InteractionWatch,
  ): Promise<string | undefined> {
    if (!this.#harness.armTool) {
      return "armTool is undefined — that a palette tool that is only armed is no gesture was not verified";
    }
    await this.#kit.importFirstText(modeler);
    await this.#kit.settle();
    const mark = watch.delivered.length;
    await this.#harness.armTool(modeler);
    await this.#kit.settle();
    if (interaction.active() || watch.delivered.length > mark) {
      Violation.raise(
        `a palette tool that is only armed counted as a gesture (active() ${String(interaction.active())}, onChange delivered ${JSON.stringify(watch.delivered.slice(mark))}) — no gesture runs until its press`,
      );
    }
    await this.#kit.importFirstText(
      modeler,
      "importText(canonicalTexts[0]) rejected with a tool armed",
    );
    await this.#kit.settle();
    if (interaction.active() || watch.delivered.length > mark) {
      Violation.raise(
        `an import with a palette tool armed changed interaction (active() ${String(interaction.active())}, onChange delivered ${JSON.stringify(watch.delivered.slice(mark))})`,
      );
    }
    return undefined;
  }

  /** a fresh instance destroyed while a move is held delivers nothing after destroy() */
  async #nothingDeliveredAfterADestroy(startGesture: GestureStarter): Promise<void> {
    const destroyed = await this.#harness.create();
    let afterDestroy: InteractionWatch | undefined;
    let mark: number;
    try {
      await this.#kit.importFirstText(destroyed);
      afterDestroy = ModelerUnderTest.of(destroyed).watchInteraction();
      await startGesture(destroyed, "move");
      mark = afterDestroy?.delivered.length ?? 0;
    } finally {
      destroyed.destroy();
    }
    await this.#kit.settle();
    if (afterDestroy && afterDestroy.delivered.length > mark) {
      Violation.raise(
        `interaction.onChange delivered ${JSON.stringify(afterDestroy.delivered.slice(mark))} after destroy() — nothing is called after destroy()`,
      );
    }
  }

  /**
   * the viewer's interaction is never active, before or after an import; the viewer joins `others`,
   * which the case destroys after the modeler
   */
  async #viewerHoldsNoGesture(others: CollaborativeModeler[]): Promise<void> {
    if (!this.#harness.createReadonly) return;
    const viewer = await this.#harness.createReadonly();
    others.push(viewer);
    if (viewer.interaction?.active()) {
      Violation.raise("the viewer's interaction.active() is true before the first import");
    }
    await this.#kit.importFirstText(viewer, "the viewer rejected canonicalTexts[0]");
    if (viewer.interaction?.active()) {
      Violation.raise(
        "the viewer's interaction.active() is true after an import — a viewer has no editing gesture",
      );
    }
  }

  /**
   * two `interaction.onChange` listeners on a fresh instance, and a move started: the first calls
   * `destroy()` on the start's true. Returns what the second heard after that, which must be
   * nothing: the contract states since 1.5 that nothing is called once `destroy()` has been called,
   * so a delivery that goes on over a copy of its listeners breaks it. The contract orders no
   * delivery, so what the second heard before the destroy counts for nothing
   */
  async #laterListenerAfterADestroy(startGesture: GestureStarter): Promise<boolean[]> {
    const later: boolean[] = [];
    let destroyed = false;
    const modeler = await this.#harness.create();
    try {
      await this.#kit.importFirstText(modeler);
      await this.#kit.settle();
      const interaction = modeler.interaction;
      if (!interaction) return later;
      interaction.onChange((active) => {
        if (!active || destroyed) return;
        destroyed = true;
        modeler.destroy();
      });
      interaction.onChange((active) => {
        if (destroyed) later.push(active);
      });
      // what the start throws once the modeler is gone is the destroy case's advisory, not this
      // law: a pointer handler throws to the window, where a browser's test runner fails the whole
      // run
      const errors = WindowErrors.listen();
      try {
        await new Attempt(async () => {
          await startGesture(modeler, "move");
        }).error();
        await this.#kit.settle();
      } finally {
        errors.stop();
      }
    } finally {
      if (!destroyed) modeler.destroy();
    }
    return later;
  }
}

export const interactionCase: ConformanceCase = {
  name: "interaction (when present, 1.5): active() follows every gesture to its drop and its cancel, never an armed tool, and onChange reports each change once",
  run: (harness) => new InteractionCheck(harness).interactionFollowsGestures(),
};

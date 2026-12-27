import type { CollaborativeModeler } from "../index.js";
import { Violation, JsonSnapshot, type KeyedInstance } from "./support.js";
import { type InteractionWatch, type ListenerImportResult } from "./user-input.js";

/**
 * The kit's steps on one modeler or viewer a case created: each reads or drives the contract and
 * fails the case, or reports, the way the laws ask for.
 */
export class ModelerUnderTest {
  private constructor(private readonly modeler: CollaborativeModeler) {}

  static of(modeler: CollaborativeModeler): ModelerUnderTest {
    return new ModelerUnderTest(modeler);
  }

  exportOrFail(when: string): string {
    try {
      return this.modeler.exportText();
    } catch (error) {
      Violation.raise(`exportText threw ${when}: ${String(error)}`);
    }
  }

  /**
   * `exportText()`, or `undefined` where it throws: read in a Promise's callback, where a throw
   * would reach no case
   */
  exportedNow(): string | undefined {
    try {
      return this.modeler.exportText();
    } catch {
      return undefined;
    }
  }

  async importOrFail(text: string, failure: string): Promise<void> {
    await this.modeler
      .importText(text)
      .catch((error: unknown) => Violation.raise(`${failure}: ${String(error)}`));
  }

  /**
   * `importText(text)` from a listener, its outcome caught at once: a rejection nobody awaits yet
   * would reach the window as an unhandled one
   */
  importFromAListener(
    text: string,
    onSettled: () => void = () => undefined,
  ): Promise<ListenerImportResult> {
    return this.modeler.importText(text).then(
      () => {
        onSettled();
        return { exported: this.exportedNow() };
      },
      (error: unknown) => {
        onSettled();
        return { rejected: String(error) };
      },
    );
  }

  sortedIds(): string[] | undefined {
    return this.modeler.elements
      ? [...this.modeler.elements.list().map((element) => element.id)].sort()
      : undefined;
  }

  selection(): string {
    return this.modeler.elements
      ? JSON.stringify([...this.modeler.elements.selection()].sort())
      : "";
  }

  /** L5 on a fresh instance: getViewState neither throws nor reports a non-finite number */
  viewStateBeforeImport(kind: KeyedInstance): void {
    const onTheViewer = kind === "viewer";
    let state: unknown;
    try {
      state = this.modeler.getViewState();
    } catch (error) {
      Violation.raise(
        `${onTheViewer ? "the viewer's " : ""}getViewState threw before the first import: ${String(error)}`,
      );
    }
    if (state !== undefined) {
      new JsonSnapshot(state).assertFinite(
        `${onTheViewer ? "on the viewer " : ""}before the first import`,
      );
    }
  }

  watchInteraction(): InteractionWatch | undefined {
    const interaction = this.modeler.interaction;
    if (!interaction) return undefined;
    const watch: InteractionWatch = { delivered: [], mismatches: 0, stop: () => undefined };
    watch.stop = interaction.onChange((active) => {
      watch.delivered.push(active);
      if (interaction.active() !== active) watch.mismatches += 1;
    });
    return watch;
  }
}

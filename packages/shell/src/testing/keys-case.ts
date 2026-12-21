import { type KeyReach, KeyPress } from "./key-press.js";
import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellCaseOutcome, ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import { KitPage } from "./kit-page.js";
import type { PageLike } from "./page.js";
import { type InjectedKind, PageProbes } from "./page-tools.js";

/**
 * Every kind of text field a modeler or its host renders: inspector and dialog fields, the label
 * editor, code editors (EditContext, Monaco).
 */
const TEXT_FIELDS: ReadonlyArray<readonly [InjectedKind, string]> = [
  ["input", "a text field"],
  ["textarea", "a textarea"],
  ["contenteditable", "an editable label"],
  ["editcontext", "an EditContext editor"],
  ["monaco", "a Monaco editor"],
];

const UNDO_REDO_PRESSES = [
  "Control+KeyZ",
  "Meta+KeyZ",
  "Control+Shift+KeyZ",
  "Meta+Shift+KeyZ",
  "Control+KeyY",
] as const;

const ONE_STEP_UP = 135;
const TWO_STEPS_UP = 182;

/**
 * The `keys` case: the chrome's keys on the canvas, in text fields, under modal and non-modal
 * overlays and with the menu open.
 */
class KeysCase implements ShellConformanceCase {
  readonly name = "keys";

  async run<P extends PageLike>(
    rawPage: P,
    harness: ShellConformanceHarness<P>,
  ): Promise<ShellCaseOutcome | void> {
    const page = KitPage.of(rawPage);
    const root = harness.root ?? DEFAULT_ROOT;
    const outcome = new CaseOutcome("keys", harness.host);
    await page.open(harness, { size: new CaseSizes(harness.sizes).first(), requested: LIGHT });
    await page.settle();
    if (!(await page.focusTarget(root, "canvas"))) {
      throw outcome.error([
        "canvas: the diagram-js <svg> (.djs-container > svg) cannot take focus",
      ]);
    }
    await page.inPage(PageProbes.clearKeysProbe, null);
    const zoom = (await page.inPage(PageProbes.afterPressProbe, { root })).zoom;
    if (zoom === null) {
      throw outcome.error(['zoom: no readout [data-zoom="actual"] showing a percentage']);
    }
    const walk = new KeysWalk(page, root, harness, zoom);
    await walk.zoomKeys();
    await walk.canvasKeys();
    await walk.blockedKeys();
    await walk.menuAndFitKeys();
    return outcome.finish(walk.problems, []);
  }
}

/**
 * One walk of the `keys` case through the keys, with the zoom it last read and what it found.
 */
class KeysWalk {
  readonly #problems: string[] = [];
  #current: number;

  constructor(
    private readonly page: KitPage,
    private readonly root: string,
    private readonly harness: Pick<ShellConformanceHarness<PageLike>, "host" | "ideHost">,
    zoom: number,
  ) {
    this.#current = zoom;
  }

  get problems(): readonly string[] {
    return this.#problems;
  }

  /** The zoom keys with Cmd/Ctrl act; without it they reach no one. */
  async zoomKeys(): Promise<void> {
    await this.#press("Control+Digit0", "handled", 100);
    const pairs: Array<[string, string]> = [
      ["Control+Equal", "Control+Minus"],
      ["Control+Shift+Equal", "Control+Shift+Minus"],
      ["Meta+Equal", "Meta+Minus"],
      ["Meta+Shift+Equal", "Meta+Shift+Minus"],
      ["Control+NumpadAdd", "Control+NumpadSubtract"],
      ["Meta+NumpadAdd", "Meta+NumpadSubtract"],
    ];
    for (const [zoomIn, zoomOut] of pairs) {
      await this.#press(zoomIn, "handled", ONE_STEP_UP);
      await this.#press(zoomOut, "handled", 100);
    }
    for (const zoomToActual of ["Meta+Digit0", "Control+Numpad0"]) {
      await this.#press("Control+Equal", "handled", ONE_STEP_UP);
      await this.#press(zoomToActual, "handled", 100);
    }
    for (const key of [
      "Equal",
      "Minus",
      "Shift+Equal",
      "Shift+Minus",
      "NumpadAdd",
      "NumpadSubtract",
    ]) {
      await this.#press(key, "free", "unchanged", "on the canvas without Cmd/Ctrl");
    }
    for (const key of [
      "Digit0",
      "Control+Alt+Equal",
      "Control+Alt+Minus",
      "Control+Shift+Digit1",
    ]) {
      await this.#press(key, undefined, "unchanged");
    }
  }

  /** The keys the shell leaves to the canvas, the host or the document's history. */
  async canvasKeys(): Promise<void> {
    const { page, root, harness } = this;
    await this.#press("F1", "free", undefined);
    await this.#press("Escape", "free", undefined, "on the canvas without a menu or dialog");
    if (await page.inPage(PageProbes.canvasHandlesProbe, { root, key: "F9" })) {
      await this.#press("F9", "canvas", undefined, "handled by the canvas");
    }
    await page.inPage(PageProbes.removeInjectedProbe, null);
    // Orca keeps no history for a custom editor and hands Cmd/Ctrl+Z to the frame, where the
    // canvas owns it: no IDE runs it a second time, so where the key goes on is the modeler's.
    if (harness.host === "ide" && harness.ideHost !== "orca") {
      // Guide §13.5: on the canvas, undo and redo use the document's history, never the canvas's.
      for (const key of UNDO_REDO_PRESSES) {
        await this.#press(
          key,
          "free",
          undefined,
          "on the canvas (undo and redo belong to the VS Code document)",
        );
      }
    }
    // Guide §13.5: keys the canvas uses act on the canvas only, select all included; in VS Code an
    // unhandled Cmd/Ctrl+A would select the webview's text instead.
    for (const key of ["Control+KeyA", "Meta+KeyA"]) {
      await this.#press(
        key,
        "canvas",
        undefined,
        "on the canvas (select all acts on the canvas only)",
      );
    }
  }

  /** Text fields and modal overlays block the chrome's keys; popovers and non-modal dialogs do not. */
  async blockedKeys(): Promise<void> {
    await this.#press("Control+Equal", "handled", ONE_STEP_UP);
    // Only Chromium has EditContext: elsewhere no editor can use it.
    const editContext = await this.page.inPage(PageProbes.editContextProbe, null);
    for (const [kind, field] of TEXT_FIELDS) {
      if (kind === "editcontext" && !editContext) continue;
      await this.#inside(kind, field, async () => {
        await this.#press("Control+Equal", "blocked", "unchanged", `in ${field}`);
        await this.#press("Control+Minus", "blocked", "unchanged", `in ${field}`);
        await this.#press("Shift+Digit1", "free", "unchanged", `in ${field}`);
        await this.#press("Control+KeyZ", "blocked", undefined, `in ${field}`);
        await this.#press("Meta+Shift+KeyZ", "blocked", undefined, `in ${field}`);
        await this.#press("Control+KeyY", "blocked", undefined, `in ${field}`);
      });
    }
    await this.#inside("modal", "a modal dialog", async () => {
      await this.#press("Control+Equal", "blocked", "unchanged", "with a modal dialog open");
      await this.#press("Shift+Digit1", "free", "unchanged", "with a modal dialog open");
      await this.#press("Escape", "blocked", undefined, "with a modal dialog open");
    });
    await this.#inside("popover", "a popover", async () => {
      await this.#press("Control+Minus", "handled", 100, "in a popover");
      await this.#press("Control+Equal", "handled", ONE_STEP_UP, "in a popover");
      await this.#press("Escape", "blocked", undefined, "with a popover open");
    });
    // Guide §5.8 (design system 1.15.0): only a modal dialog blocks, by role or as a <dialog>.
    await this.#inside("modal-dialog", "a showModal() <dialog>", async () => {
      await this.#press(
        "Control+Equal",
        "blocked",
        "unchanged",
        "with a showModal() <dialog> open",
      );
    });
    await this.#inside("dialog", "a non-modal <dialog>", async () => {
      await this.#press("Control+Minus", "handled", 100, "in a non-modal <dialog>");
      await this.#press("Control+Equal", "handled", ONE_STEP_UP, "in a non-modal <dialog>");
    });
  }

  /** Escape closes the open menu; Shift+1 on the canvas fits the view. */
  async menuAndFitKeys(): Promise<void> {
    const { page, root } = this;
    if (await page.openMenuByClick(root)) {
      await page.inPage(PageProbes.clearKeysProbe, null);
      await this.#press("Escape", "handled", undefined, "with the menu open");
      if (await page.findOverlay(root, "menu")) {
        this.#problems.push("Escape with the menu open did not close it");
      }
    }
    await page.focusTarget(root, "canvas");
    await this.#press("Control+Equal", "handled", TWO_STEPS_UP);
    await page.keyboard.press("Shift+Digit1");
    this.#problems.push(...(await this.#fitKeyProblems()));
  }

  async #press(
    key: string,
    reach: KeyReach | undefined,
    zoom: number | "unchanged" | undefined,
    context = "on the canvas",
  ): Promise<void> {
    const { page, root } = this;
    const before = this.#current;
    await page.keyboard.press(key);
    let after = await page.inPage(PageProbes.afterPressProbe, { root });
    const where = `${key} ${context}`;
    if (reach) {
      const problem = new KeyPress(where).reachProblem(reach, this.harness.host, after);
      if (problem) this.#problems.push(problem);
    }
    if (zoom === undefined) return;
    const expected = zoom === "unchanged" ? before : zoom;
    // a readout that has not moved yet may still be waiting for its frame; a wrong one stays wrong
    for (let poll = 0; after.zoom === before && expected !== before && poll < 10; poll++) {
      await page.waitForTimeout(50);
      after = await page.inPage(PageProbes.afterPressProbe, { root });
    }
    if (after.zoom !== expected) {
      this.#problems.push(
        zoom === "unchanged"
          ? `${where} changed the zoom from ${before}% to ${after.zoom ?? "?"}%; it must not act`
          : `${where} zoomed to ${after.zoom ?? "?"}% from ${before}%, expected ${expected}% (exactly one step)`,
      );
    }
    this.#current = after.zoom ?? this.#current;
  }

  async #inside(kind: InjectedKind, context: string, steps: () => Promise<void>): Promise<void> {
    const { page, root } = this;
    if (await page.inPage(PageProbes.injectProbe, { root, kind })) await steps();
    else this.#problems.push(`cannot focus ${context} stand-in inside the root`);
    await page.inPage(PageProbes.removeInjectedProbe, null);
  }

  /** Shift+1 on the canvas reaches the shell and fits the view (at most 100%). */
  async #fitKeyProblems(): Promise<string[]> {
    const { page, root } = this;
    const problems: string[] = [];
    let fitted = await page.inPage(PageProbes.afterPressProbe, { root });
    const reachProblem = new KeyPress("Shift+Digit1 on the canvas").reachProblem(
      "handled",
      this.harness.host,
      fitted,
    );
    if (reachProblem) problems.push(reachProblem);
    for (let poll = 0; (fitted.zoom === null || fitted.zoom > 100) && poll < 20; poll++) {
      await page.waitForTimeout(50);
      fitted = await page.inPage(PageProbes.afterPressProbe, { root });
    }
    if (fitted.zoom === null || fitted.zoom > 100) {
      problems.push(
        `Shift+Digit1 on the canvas left the zoom at ${fitted.zoom ?? "?"}%, expected a fit (at most 100%)`,
      );
    }
    return problems;
  }
}

export const keysCase: ShellConformanceCase = new KeysCase();

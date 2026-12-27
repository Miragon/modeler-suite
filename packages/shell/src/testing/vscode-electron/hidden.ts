import type { PlatformKeys } from "./launch.js";
import { MotionCheck } from "./motion.js";
import type { VsCodeSmokeHiddenResult, VsCodeSmokeHistoryView } from "./result.js";
import { VSCODE_COLOR_THEMES, type VsCodeColorTheme } from "./themes.js";
import { Poll } from "./wait.js";
import type { CanvasFacts, ContainerSize, KeyRecord, ViewFacts } from "./webview.js";
import { VsCodeThemeKind } from "../vscode-theme-kind.js";
import { CanvasSnapshot } from "./canvas-facts.js";
import { ViewSnapshot } from "./view-snapshot.js";

/** Pressed while the modeler's tab is hidden: a canvas key (the fit) that types `!` into a text editor. */
const HIDDEN_KEY = "Shift+Digit1";

/** What the hidden step reads and does in a running VS Code. */
export interface HiddenSession {
  keys: PlatformKeys;
  /** A Playwright chord, its key last as a `KeyboardEvent.code` (`Shift+Digit1`). */
  press(chord: string): Promise<void>;
  /** Clears the webview's text selection and focuses the canvas `<svg>`; whether it holds the focus then. */
  focusCanvas(): Promise<boolean>;
  /** The canvas's zoom, the scale of the viewport's matrix. */
  scale(): Promise<number>;
  view(): Promise<ViewFacts>;
  canvas(): Promise<CanvasFacts>;
  /**
   * Marks the webview's document and records its keys and the sizes of its canvas container from
   * now on; false when the webview has no canvas container.
   */
  startWatching(): Promise<boolean>;
  /** The webview's document still carries the mark: VS Code kept it while the tab was hidden. */
  stillMarked(): Promise<boolean>;
  takeKeys(): Promise<KeyRecord[]>;
  takeSizes(): Promise<ContainerSize[]>;
  /** The workbench shows the modeler's webview frame. */
  webviewShown(): Promise<boolean>;
  /** The active editor is a text editor. */
  textEditorActive(): Promise<boolean>;
  /** The active editor has unsaved changes. */
  dirty(): Promise<boolean>;
  /** The theme type `.monaco-workbench` shows (`vs`, `vs-dark`, `hc-black`, `hc-light`). */
  workbenchThemeType(): Promise<string | undefined>;
  /** Switches the workbench to `theme`; why it did not, or undefined. */
  switchTheme(theme: VsCodeColorTheme): Promise<string | undefined>;
  /** Waits until the webview shows `theme`; why it does not, or undefined. */
  webviewShowsTheme(theme: VsCodeColorTheme): Promise<string | undefined>;
}

export interface HiddenCheckOptions {
  /** How long VS Code may take to switch the tabs, and a key to show its effect. */
  effectTimeoutMs: number;
  /** How long the view has to hold after the tab came back, and a key gets to arrive. */
  graceMs: number;
  intervalMs: number;
  /** Where the theme switched to while the tab is hidden comes from: the first of another type than the one shown. */
  colorThemes: readonly VsCodeColorTheme[];
}

/** The view and canvas before the tab was hidden. */
interface HiddenStart {
  view: ViewFacts;
  canvas: CanvasFacts;
}

/** The theme switched to while the tab was hidden, and why the switch failed, if it did. */
interface HiddenThemeSwitch {
  theme: VsCodeColorTheme;
  missed: string | undefined;
}

/**
 * Checks the webview while its tab is hidden: one run on one session, which collects its result
 * and failures.
 */
export class HiddenCheck {
  readonly #session: HiddenSession;
  readonly #options: HiddenCheckOptions;
  readonly #failures: string[] = [];
  readonly #result: VsCodeSmokeHiddenResult = { sizesWhileHidden: [] };

  private constructor(session: HiddenSession, options: HiddenCheckOptions) {
    this.#session = session;
    this.#options = options;
  }

  /** The first of `candidates`, then of VS Code's default themes, whose type the workbench does not show. */
  static themeWhileHidden(
    candidates: readonly VsCodeColorTheme[],
    shownType: string | undefined,
  ): VsCodeColorTheme {
    return [...candidates, ...VSCODE_COLOR_THEMES].find(
      (theme) => VsCodeThemeKind.of(theme.kind).workbenchClass() !== shownType,
    )!;
  }

  /**
   * The hidden step (0.8): a modeler's editor in a background tab keeps its webview (the extension
   * registers it with `retainContextWhenHidden`), takes no key while hidden and comes back as it was.
   * The step zooms away from the fit, so that a refit would show, selects every element, so that a
   * dropped selection would show, and opens a new untitled text file in the same group
   * (Cmd/Ctrl+N). While the modeler's tab is hidden it presses Shift+1, which has to reach the text
   * editor and not the webview, and switches the color theme. Once the untitled editor is closed
   * again, the webview has to be the same document, with the same canvas, view and
   * selection, held for `graceMs`, and has to show the theme switched while it was hidden. The sizes
   * the canvas container reported while hidden (none in VS Code 1.96 and 1.144, which keep the size,
   * or 0 × 0) are in the result.
   */
  static async run(
    session: HiddenSession,
    options: HiddenCheckOptions,
  ): Promise<{ result: VsCodeSmokeHiddenResult; failures: string[] }> {
    return new HiddenCheck(session, options).#run();
  }

  async #run(): Promise<{ result: VsCodeSmokeHiddenResult; failures: string[] }> {
    const start = await this.#prepare();
    if (start && (await this.#hide())) {
      const themeSwitch = await this.#whileHidden(start.view);
      await this.#comeBack(start, themeSwitch);
    }
    return { result: this.#result, failures: this.#failures };
  }

  #poll(): Poll {
    return new Poll(this.#options.effectTimeoutMs, this.#options.intervalMs);
  }

  /** Zooms away from the fit, selects every element and starts watching; the view and canvas then. */
  async #prepare(): Promise<HiddenStart | undefined> {
    const session = this.#session;
    const { modifier } = session.keys;
    if (!(await session.focusCanvas())) {
      this.#failures.push("the canvas <svg> did not take the focus");
      return undefined;
    }
    if (!(await MotionCheck.zoomAway(session, this.#options))) {
      this.#failures.push(
        `${modifier}+Equal and ${modifier}+Minus left the zoom as it was, so a refit after the tab came back would not show`,
      );
    }
    const selectAll = `${modifier}+KeyA`;
    await session.press(selectAll);
    const selected = await this.#poll().until(
      () => session.view(),
      (view) => view.selected.length > 0,
    );
    if (!selected.met) {
      this.#failures.push(
        `${selectAll} selected no element of the canvas, so the hidden tab had no selection to keep`,
      );
    }
    if (!(await session.startWatching())) {
      this.#failures.push("the webview has no canvas container to watch");
      return undefined;
    }
    // The recorder's first report is the container's current size.
    await Poll.delay(this.#options.graceMs);
    await session.takeSizes();
    const view = await session.view();
    const canvas = await session.canvas();
    this.#result.before = HiddenCheck.#summarize(view);
    return { view, canvas };
  }

  /** Opens an untitled text editor in front of the modeler's; whether it hid the webview. */
  async #hide(): Promise<boolean> {
    const session = this.#session;
    const newFile = `${session.keys.modifier}+KeyN`;
    await session.press(newFile);
    const hidden = await this.#poll().until(
      async () => (await session.textEditorActive()) && !(await session.webviewShown()),
      (done) => done,
    );
    if (hidden.met) {
      // The webview had the focus, so it saw the key that opened the text editor.
      await session.takeKeys();
      return true;
    }
    const opened = await session.textEditorActive();
    this.#failures.push(
      opened
        ? "VS Code still shows the modeler's webview with the untitled text editor in front of it"
        : `${newFile} did not open an untitled text editor in front of the modeler's editor`,
    );
    if (opened) await this.#closeUntitled();
    return false;
  }

  /** Presses a key and switches the theme while the tab is hidden; the view has to hold meanwhile. */
  async #whileHidden(before: ViewFacts): Promise<HiddenThemeSwitch> {
    const session = this.#session;
    await session.press(HIDDEN_KEY);
    const typed = await this.#poll().until(
      () => session.dirty(),
      (dirty) => dirty,
    );
    await Poll.delay(this.#options.graceMs);
    const received = await session.takeKeys();
    if (received.length > 0) {
      this.#failures.push(
        `the hidden editor's webview received ${HiddenCheck.#describeKeys(received)}, pressed in the text editor in front of it`,
      );
    } else if (!typed.met) {
      this.#failures.push(
        `${HIDDEN_KEY} reached neither the untitled text editor nor the hidden webview, so whether the webview takes keys while hidden was not seen`,
      );
    }

    const theme = HiddenCheck.themeWhileHidden(
      this.#options.colorThemes,
      await session.workbenchThemeType(),
    );
    this.#result.theme = theme.name;
    const missed = await session.switchTheme(theme);
    if (missed) this.#failures.push(`while the tab was hidden, ${missed}`);

    await Poll.delay(this.#options.graceMs);
    this.#failures.push(
      ...HiddenCheck.#viewDifferences(before, await session.view(), "while the tab was hidden"),
    );
    this.#result.sizesWhileHidden = await session.takeSizes();
    return { theme, missed };
  }

  /** Closes the untitled editor; the webview has to come back as the same document, view and theme. */
  async #comeBack(start: HiddenStart, themeSwitch: HiddenThemeSwitch): Promise<void> {
    const session = this.#session;
    if (!(await this.#closeUntitled())) return;
    const back = await this.#poll().until(
      async () => !(await session.textEditorActive()) && (await session.webviewShown()),
      (done) => done,
    );
    if (!back.met) {
      this.#failures.push(
        "the modeler's editor did not come back once the untitled text editor closed",
      );
      return;
    }
    if (!(await session.stillMarked())) {
      this.#failures.push(
        "the webview came back as a new document: VS Code did not keep it while the tab was hidden (retainContextWhenHidden)",
      );
      return;
    }

    const settled = await this.#poll().until(
      () => session.view(),
      (view) => HiddenCheck.#keptView(start.view, view),
    );
    await Poll.delay(this.#options.graceMs);
    const after = settled.met ? await session.view() : settled.value;
    this.#failures.push(
      ...HiddenCheck.#viewDifferences(start.view, after, "after the tab came back"),
    );
    this.#result.afterReturn = HiddenCheck.#summarize(after);

    const canvasAfter = await session.canvas();
    if (!CanvasSnapshot.of(canvasAfter).same(start.canvas)) {
      this.#failures.push(
        `after the tab came back, the canvas shows ${CanvasSnapshot.of(canvasAfter).describe()}, before it was hidden ${CanvasSnapshot.of(start.canvas).describe()}`,
      );
    }
    const missedTheme = themeSwitch.missed
      ? undefined
      : await session.webviewShowsTheme(themeSwitch.theme);
    if (missedTheme) this.#failures.push(`after the tab came back, ${missedTheme}`);
  }

  /**
   * Empties the untitled text editor the step typed into, so that it closes without asking to save
   * (an untitled file without text is no change), and closes it. Whether it closed.
   */
  async #closeUntitled(): Promise<boolean> {
    const session = this.#session;
    for (const chord of ["Backspace", session.keys.undo]) {
      if (!(await session.dirty())) break;
      await session.press(chord);
      await this.#poll().until(
        () => session.dirty(),
        (dirty) => !dirty,
      );
    }
    if (await session.dirty()) {
      this.#failures.push(
        "the untitled text editor kept the typed text, so the step left it open instead of answering a save prompt",
      );
      return false;
    }
    await session.press(session.keys.close);
    return true;
  }

  static #summarize(view: ViewFacts): VsCodeSmokeHistoryView {
    return { zoom: Math.round(view.scale * 100), selected: view.selected.length };
  }

  static #describeView(view: ViewFacts): string {
    return `zoom ${Math.round(view.scale * 100)}% at ${Math.round(view.translateX)}, ${Math.round(view.translateY)}`;
  }

  static #describeKeys(records: readonly KeyRecord[]): string {
    return [...new Set(records.map((record) => record.code || record.key))].join(", ");
  }

  static #keptView(before: ViewFacts, now: ViewFacts): boolean {
    const { lost, gained } = ViewSnapshot.of(before).selectionChangeTo(now);
    return ViewSnapshot.of(before).same(now) && lost.length === 0 && gained.length === 0;
  }

  /** What differs between the view and selection `before` and `now`, as failure texts. */
  static #viewDifferences(before: ViewFacts, now: ViewFacts, when: string): string[] {
    const failures: string[] = [];
    if (!ViewSnapshot.of(before).same(now)) {
      failures.push(
        `${when}, the view moved: ${HiddenCheck.#describeView(before)} before, ${HiddenCheck.#describeView(now)}`,
      );
    }
    const { lost, gained } = ViewSnapshot.of(before).selectionChangeTo(now);
    if (lost.length > 0) failures.push(`${when}, the selection lost ${lost.join(", ")}`);
    if (gained.length > 0) failures.push(`${when}, the selection gained ${gained.join(", ")}`);
    return failures;
  }
}

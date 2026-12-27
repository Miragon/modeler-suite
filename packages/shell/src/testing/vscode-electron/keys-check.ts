import type { PlatformKeys } from "./launch.js";
import type { VsCodeSmokeKeysResult } from "./result.js";
import { Poll } from "./wait.js";
import type { KeyRecord, WorkbenchFocus } from "./webview.js";

/** VS Code's window zoom: Electron's zoom level of every window and the workbench's pixel ratio. */
export interface WindowZoom {
  levels: number[];
  devicePixelRatio: number;
}

export interface ClipboardContent {
  formats: string[];
  text: string;
}

/** What the keys step reads and does in a running VS Code. */
export interface KeysSession {
  keys: PlatformKeys;
  /** A Playwright chord, its key last as a `KeyboardEvent.code` (`Control+Shift+Equal`). */
  press(chord: string): Promise<void>;
  /** Starts recording the webview's keys, clears its text selection and focuses the canvas. */
  focusCanvas(): Promise<boolean>;
  readout(): Promise<string | null>;
  takeKeyRecords(): Promise<KeyRecord[]>;
  selectedElements(): Promise<number>;
  textSelection(): Promise<string>;
  workbenchFocus(): Promise<WorkbenchFocus>;
  windowZoom(): Promise<WindowZoom>;
  clipboard(): Promise<ClipboardContent>;
}

export interface KeysCheckOptions {
  /** How long a key may take to arrive in the webview, and then until the canvas shows its effect. */
  effectTimeoutMs: number;
  /** How long VS Code gets after a key to act on it, had it reached the workbench. */
  graceMs: number;
  intervalMs: number;
  /** How long a fit animates (`FIT_ANIMATION_MS`); a Shift+1's readout is read after it. */
  fitAnimationMs: number;
}

/** What a zoom key has to do to the readout: zoom in, zoom out, show 100 % or the fit. */
export type ZoomEffect = "in" | "out" | "actual" | "fit";

export interface ZoomKeyPress {
  chord: string;
  effect: ZoomEffect;
}

/**
 * Checks the keys that reach the webview: one run on one session, which collects its result and
 * failures.
 */
export class KeysCheck {
  readonly #session: KeysSession;
  readonly #options: KeysCheckOptions;
  readonly #failures: string[] = [];
  readonly #result: VsCodeSmokeKeysResult = {
    zoom: [],
    windowZoomLevels: { before: [], after: [] },
    selected: 0,
  };
  #windowZoomBefore: WindowZoom = { levels: [], devicePixelRatio: 0 };
  #windowZoomed = false;
  #focusBefore: WorkbenchFocus = { webview: false, sideBar: false, where: "" };
  /** The readout the last zoom key left. */
  #current: number | undefined;
  /** The readout of the first fit, which the last Shift+1 has to come back to. */
  #fit = 0;

  private constructor(session: KeysSession, options: KeysCheckOptions) {
    this.#session = session;
    this.#options = options;
  }

  /**
   * The zoom keys of guide §5.8 and §13.5 after a first Shift+1, in an order where each one changes
   * the readout: 100 %, three ways to zoom in, 100 % again, three ways to zoom out, 100 % from the
   * numpad, then the fit. Every variant VS Code binds to its own window zoom or to the side bar is
   * among them.
   */
  static zoomKeyPresses(modifier: PlatformKeys["modifier"]): ZoomKeyPress[] {
    return [
      { chord: `${modifier}+Digit0`, effect: "actual" },
      { chord: `${modifier}+Equal`, effect: "in" },
      { chord: `${modifier}+Shift+Equal`, effect: "in" },
      { chord: `${modifier}+NumpadAdd`, effect: "in" },
      { chord: `${modifier}+Digit0`, effect: "actual" },
      { chord: `${modifier}+Minus`, effect: "out" },
      { chord: `${modifier}+Shift+Minus`, effect: "out" },
      { chord: `${modifier}+NumpadSubtract`, effect: "out" },
      { chord: `${modifier}+Numpad0`, effect: "actual" },
      { chord: "Shift+Digit1", effect: "fit" },
    ];
  }

  /** The whole percentage of a readout ("86%", German "86 %"); undefined without one. */
  static percentOf(readout: string | null | undefined): number | undefined {
    const digits = /\d+/.exec(readout ?? "");
    return digits ? Number(digits[0]) : undefined;
  }

  /**
   * Whether the readout `now` shows `effect` after `previous`. A fit has to show the reference `fit`
   * exactly: both fits settle on the same target, so only a frame of the animation or a wrong target
   * differs from it.
   */
  static zoomEffectShown(
    effect: ZoomEffect,
    previous: number | undefined,
    now: number | undefined,
    fit: number,
  ): boolean {
    if (now === undefined) return false;
    switch (effect) {
      case "in":
        return previous !== undefined && now > previous;
      case "out":
        return previous !== undefined && now < previous;
      case "actual":
        return now === 100;
      case "fit":
        return now === fit;
    }
  }

  static #shown(percent: number | undefined): string {
    return percent === undefined ? "no readout" : `${percent}%`;
  }

  static #missedZoomEffect(
    { chord, effect }: ZoomKeyPress,
    previous: number | undefined,
    readout: { value: number | undefined; met: boolean },
    fit: number,
  ): string {
    const shows = `the readout shows ${KeysCheck.#shown(readout.value)}`;
    switch (effect) {
      case "in":
      case "out":
        return `${chord} did not zoom the canvas ${effect}: ${shows}, ${KeysCheck.#shown(previous)} before`;
      case "actual":
        return `${chord} did not zoom the canvas to 100%: ${shows}`;
      case "fit": {
        const where = readout.met
          ? shows
          : `the readout still changes, at ${KeysCheck.#shown(readout.value)}`;
        return `${chord} did not fit the canvas: ${where}, the first Shift+Digit1 fit it at ${fit}%`;
      }
    }
  }

  static sameWindowZoom(before: WindowZoom, after: WindowZoom): boolean {
    return (
      before.devicePixelRatio === after.devicePixelRatio &&
      before.levels.length === after.levels.length &&
      before.levels.every((level, index) => level === after.levels[index])
    );
  }

  static #describeWindowZoom({ levels, devicePixelRatio }: WindowZoom): string {
    return `zoom level ${levels.join(", ") || "?"} and device pixel ratio ${devicePixelRatio}`;
  }

  static #excerpt(text: string): string {
    const line = text.replace(/\s+/g, " ").trim();
    return line.length > 60 ? `${line.slice(0, 60)}…` : line;
  }

  static #sameClipboard(before: ClipboardContent, after: ClipboardContent): boolean {
    return before.text === after.text && before.formats.join("\n") === after.formats.join("\n");
  }

  /** The last record of the key `chord` presses; its `code` is the chord's last part. */
  static #recordOf(records: readonly KeyRecord[], chord: string): KeyRecord | undefined {
    const code = chord.split("+").pop();
    return records.filter((record) => record.code === code).pop();
  }

  static #reachedWindow(chord: string): string {
    return `${chord} reached the webview's window, where VS Code runs its own binding for it`;
  }

  static #movedFocus(chord: string, from: string, to: string): string {
    return `${chord} moved VS Code's focus from ${from} to ${to}`;
  }

  /**
   * The keys step (0.7): with the focus on the canvas, the zoom keys and Shift+1 change the readout as
   * guide §5.8 says, none of them reaches the webview's `window` (where VS Code forwards every key to
   * its own bindings), VS Code's window zoom stays as it was and Cmd/Ctrl+0 leaves the side bar alone.
   * Then Cmd/Ctrl+A selects the canvas's elements and no text, and Cmd/Ctrl+C leaves the clipboard
   * alone; a key the canvas handled does not reach `window` either. A key that never reaches the
   * webview ends the step, since every later one would fail the same way.
   */
  static async run(
    session: KeysSession,
    options: KeysCheckOptions,
  ): Promise<{ result: VsCodeSmokeKeysResult; failures: string[] }> {
    return new KeysCheck(session, options).#run();
  }

  async #run(): Promise<{ result: VsCodeSmokeKeysResult; failures: string[] }> {
    const session = this.#session;
    this.#windowZoomBefore = await session.windowZoom();
    this.#result.windowZoomLevels.before = this.#windowZoomBefore.levels;
    if (!(await session.focusCanvas())) {
      this.#failures.push("the canvas <svg> did not take the focus");
      return this.#finish();
    }
    this.#focusBefore = await session.workbenchFocus();
    await session.takeKeyRecords();
    const start = KeysCheck.percentOf(await session.readout());
    this.#result.start = start;
    if (start === undefined) {
      this.#failures.push("the zoom panel shows no readout");
      return this.#finish();
    }
    // A key that never arrived ends the step: every later one would fail the same way.
    const arrived =
      (await this.#firstFit(start)) && (await this.#zoomKeys()) && (await this.#selectAll());
    if (arrived) await this.#copy();
    return this.#finish();
  }

  async #finish(): Promise<{ result: VsCodeSmokeKeysResult; failures: string[] }> {
    this.#result.windowZoomLevels.after = (await this.#session.windowZoom()).levels;
    return { result: this.#result, failures: this.#failures };
  }

  #poll(): Poll {
    return new Poll(this.#options.effectTimeoutMs, this.#options.intervalMs);
  }

  /** Presses `chord` and returns its record; undefined, and a failure, when it never arrived. */
  async #press(chord: string): Promise<KeyRecord | undefined> {
    const session = this.#session;
    await session.press(chord);
    const records: KeyRecord[] = [];
    const arrived = await this.#poll().until(
      async () => {
        records.push(...(await session.takeKeyRecords()));
        return KeysCheck.#recordOf(records, chord);
      },
      (record) => record !== undefined,
    );
    if (arrived.value) return arrived.value;
    const { webview, where } = await session.workbenchFocus();
    this.#failures.push(
      `${chord} never reached the webview (VS Code's focus is on ${webview ? "the webview" : where})`,
    );
    return undefined;
  }

  async #checkWindowZoom(chord: string): Promise<void> {
    if (this.#windowZoomed) return;
    const now = await this.#session.windowZoom();
    if (KeysCheck.sameWindowZoom(this.#windowZoomBefore, now)) return;
    this.#windowZoomed = true;
    this.#failures.push(
      `VS Code zoomed its window by ${chord}: ${KeysCheck.#describeWindowZoom(this.#windowZoomBefore)} before the keys, ` +
        `${KeysCheck.#describeWindowZoom(now)} after`,
    );
  }

  async #readPercent(): Promise<number | undefined> {
    return KeysCheck.percentOf(await this.#session.readout());
  }

  /**
   * A fit animates, and on its way its readout can pass the reference fit even where its target is
   * another one: only the readout that holds still after the animation is the fit's.
   */
  async #readSettledFit(): Promise<{ value: number | undefined; met: boolean }> {
    await Poll.delay(this.#options.fitAnimationMs);
    return this.#poll().untilSettled(() => this.#readPercent());
  }

  /**
   * Takes the fit the last Shift+1 has to come back to, here: an inspector or a legend that opened
   * since the fixture's first fit moves it. Whether the key arrived.
   */
  async #firstFit(start: number): Promise<boolean> {
    const fitChord = "Shift+Digit1";
    const fitRecord = await this.#press(fitChord);
    if (!fitRecord) return false;
    if (fitRecord.reachedWindow) this.#failures.push(KeysCheck.#reachedWindow(fitChord));
    const firstFit = await this.#readSettledFit();
    if (!firstFit.met) {
      this.#failures.push(
        `the readout still changes after the first ${fitChord}, at ${KeysCheck.#shown(firstFit.value)}`,
      );
    }
    this.#fit = firstFit.value ?? start;
    this.#current = this.#fit;
    this.#result.zoom.push({ key: fitChord, percent: this.#fit });
    await Poll.delay(this.#options.graceMs);
    await this.#checkWindowZoom(fitChord);
    return true;
  }

  /** Presses every zoom key; whether each arrived. */
  async #zoomKeys(): Promise<boolean> {
    const { modifier } = this.#session.keys;
    for (const zoomPress of KeysCheck.zoomKeyPresses(modifier)) {
      // A key that goes to a fixed zoom proves nothing where the readout already shows it: zoom in
      // first.
      const goesToFixedZoom = zoomPress.effect === "actual" || zoomPress.effect === "fit";
      const alreadyThere =
        goesToFixedZoom &&
        KeysCheck.zoomEffectShown(zoomPress.effect, undefined, this.#current, this.#fit);
      const nudge: ZoomKeyPress = { chord: `${modifier}+Equal`, effect: "in" };
      if (alreadyThere && !(await this.#zoomKey(nudge))) return false;
      if (!(await this.#zoomKey(zoomPress))) return false;
    }
    return true;
  }

  async #zoomKey(zoomPress: ZoomKeyPress): Promise<boolean> {
    const { chord, effect } = zoomPress;
    const fit = this.#fit;
    const previous = this.#current;
    const record = await this.#press(chord);
    if (!record) return false;
    if (record.reachedWindow) this.#failures.push(KeysCheck.#reachedWindow(chord));
    const readout =
      effect === "fit"
        ? await this.#readSettledFit()
        : await this.#poll().until(
            () => this.#readPercent(),
            (now) => KeysCheck.zoomEffectShown(effect, previous, now, fit),
          );
    this.#current = readout.value;
    this.#result.zoom.push({ key: chord, percent: readout.value });
    if (!(readout.met && KeysCheck.zoomEffectShown(effect, previous, readout.value, fit))) {
      this.#failures.push(KeysCheck.#missedZoomEffect(zoomPress, previous, readout, fit));
    }
    await Poll.delay(this.#options.graceMs);
    await this.#checkWindowZoom(chord);
    if (chord === `${this.#session.keys.modifier}+Digit0`) await this.#checkSideBar(chord);
    return true;
  }

  async #checkSideBar(chord: string): Promise<void> {
    const after = await this.#session.workbenchFocus();
    const from = this.#focusBefore.where;
    if (after.sideBar) this.#failures.push(`${chord} moved VS Code's focus to the side bar`);
    else if (after.where !== from) {
      this.#failures.push(KeysCheck.#movedFocus(chord, from, after.where));
    }
  }

  /** Cmd/Ctrl+A selects the canvas's elements and no text; whether the key arrived. */
  async #selectAll(): Promise<boolean> {
    const session = this.#session;
    const selectAll = `${session.keys.modifier}+KeyA`;
    // An element an earlier step left selected must not make a select all that does nothing pass.
    const selectedBefore = await session.selectedElements();
    const selectAllRecord = await this.#press(selectAll);
    if (!selectAllRecord) return false;
    if (selectAllRecord.handled === true && selectAllRecord.reachedWindow) {
      this.#failures.push(
        `${selectAll} reached the webview's window after the canvas handled it, and VS Code selects the page's text with it`,
      );
    }
    const selected = await this.#poll().until(
      () => session.selectedElements(),
      (count) => count > selectedBefore,
    );
    this.#result.selected = selected.value;
    if (!selected.met) {
      const beyond = selectedBefore > 0 ? ` beyond the ${selectedBefore} selected before it` : "";
      this.#failures.push(`${selectAll} selected no element of the canvas${beyond}`);
    }
    await Poll.delay(this.#options.graceMs);
    const text = await session.textSelection();
    if (text.trim())
      this.#failures.push(`${selectAll} selected the webview's text "${KeysCheck.#excerpt(text)}"`);
    return true;
  }

  /** Cmd/Ctrl+C on the canvas leaves the clipboard alone; whether the key arrived. */
  async #copy(): Promise<boolean> {
    const session = this.#session;
    const copy = `${session.keys.modifier}+KeyC`;
    const clipboardBefore = await session.clipboard();
    const copyRecord = await this.#press(copy);
    if (!copyRecord) return false;
    if (copyRecord.handled === true && copyRecord.reachedWindow) {
      this.#failures.push(
        `${copy} reached the webview's window after the canvas copied, and VS Code copies the page's text with it`,
      );
    }
    await Poll.delay(this.#options.graceMs);
    const clipboardAfter = await session.clipboard();
    if (!KeysCheck.#sameClipboard(clipboardBefore, clipboardAfter)) {
      const formats = clipboardAfter.formats.join(", ") || "no format";
      this.#failures.push(
        `${copy} on the canvas changed the clipboard, it holds "${KeysCheck.#excerpt(clipboardAfter.text)}" (${formats}) now`,
      );
    }
    return true;
  }
}

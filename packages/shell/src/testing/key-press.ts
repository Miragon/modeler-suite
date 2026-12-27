import { type ShellHost } from "../core/index.js";
import type { RecordedKey } from "./page-tools.js";

/**
 * One key the kit pressed, and where it went.
 */
export class KeyPress {
  readonly #press: string;

  constructor(press: string) {
    this.#press = press;
  }

  reachProblem(reach: KeyReach, host: ShellHost, seen: SeenKeys): string | undefined {
    const press = this.#press;
    const shouldPrevent = reach === "handled" || reach === "canvas";
    if (host === "ide" && reach !== "free") {
      if (seen.keys.length > 0) {
        return `${press} reached a keydown listener on window; in the IDE host the shell stops it on document, or VS Code runs it again (guide §13.5)`;
      }
      const atDocument = seen.documentKeys ?? [];
      const prevented = atDocument.length === 1 ? atDocument[0]?.defaultPrevented : undefined;
      if (prevented === true && !shouldPrevent) {
        return `${press} was prevented; the shell only stops it, so the field, dialog or browser still acts (guide §13.5)`;
      }
      if (prevented === false && shouldPrevent) {
        return `${press} was stopped but not prevented; a handled key also calls preventDefault`;
      }
      return undefined;
    }
    if (seen.keys.length === 0) {
      return host === "ide"
        ? `${press} never reached window; keys the webview does not handle must go on to VS Code (guide §13.5)`
        : `${press} never reached window; outside the IDE host the shell never stops propagation`;
    }
    if (seen.keys.length > 1) return `${press} reached window ${seen.keys.length} times`;
    const prevented = seen.keys[0]?.defaultPrevented ?? false;
    if (prevented && !shouldPrevent) {
      return `${press} arrived prevented; ${reach === "free" ? "nothing may handle it" : "the browser, the field or the dialog must act"}`;
    }
    if (!prevented && shouldPrevent) {
      return `${press} arrived unprevented; a handled key calls preventDefault (the browser would zoom the page)`;
    }
    return undefined;
  }

  /** After `destroy` no listener of the shell may act on a chrome key any more. */
  afterDestroyProblem(recorded: readonly RecordedKey[]): string | undefined {
    const press = this.#press;
    if (recorded.length === 0)
      return `${press} after destroy never reached window: a shell listener still stops it`;
    if (recorded.some((key) => key.defaultPrevented)) {
      return `${press} after destroy arrived prevented: a shell listener is still installed`;
    }
    return undefined;
  }
}

/**
 * How a key press must arrive at a `keydown` listener on `window` (guide §5.8, §13.5):
 * - `handled`: the shell executes it; IDE: stopped, else it arrives prevented;
 * - `blocked`: recognized but not executed (text field, modal, Escape with a dialog); IDE: stopped,
 *   else it arrives unprevented (the browser, the field or the dialog acts);
 * - `canvas`: the canvas handled it (`defaultPrevented`); IDE: stopped, else it arrives prevented;
 * - `free`: nobody may handle it; it arrives unprevented in every host.
 * In the IDE host a stopped key never reaches `window`, so `prevented` is read on `document`.
 */
export type KeyReach = "handled" | "blocked" | "canvas" | "free";

export interface SeenKeys {
  /** What a listener on `window` saw. */
  keys: readonly RecordedKey[];
  /** What a listener on `document`, registered after the shell's, saw. */
  documentKeys?: readonly RecordedKey[];
}

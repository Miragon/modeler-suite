import { SHORTCUTS_DIALOG_KEY } from "@miragon/team-topologies-renderer";
import { KeyPress, isTextField } from "@miragon/modeler-shell";

export interface TopologyKeyTargets {
  readonly chromeRoot: HTMLElement;
  /** The `<svg>` diagram-js draws into, whose own keyboard acts while it has the focus. */
  readonly canvasSvg: SVGSVGElement;
  startScreenShown(): boolean;
  canUndo(): boolean;
  undo(): void;
  redo(): void;
  showShortcuts(): void;
}

/**
 * The web app's keys beyond the shell's: "?", undo and redo from a chrome control, and the focus back
 * to a field Cmd/Ctrl+S committed. Attached after the shell, so its listeners run after the shell's.
 */
export class TopologyKeys {
  readonly #window: Window;
  readonly #targets: TopologyKeyTargets;
  #fieldBeforeSave: HTMLElement | undefined;
  readonly #beforeShell = (event: KeyboardEvent): void => this.#rememberField(event);
  readonly #afterShell = (event: KeyboardEvent): void => this.#handle(event);

  constructor(window: Window, targets: TopologyKeyTargets) {
    this.#window = window;
    this.#targets = targets;
    window.addEventListener("keydown", this.#beforeShell, true);
    window.addEventListener("keydown", this.#afterShell);
  }

  detach(): void {
    this.#window.removeEventListener("keydown", this.#beforeShell, true);
    this.#window.removeEventListener("keydown", this.#afterShell);
  }

  #modalOpen(): boolean {
    return this.#window.document.querySelector("dialog:modal") !== null;
  }

  #rememberField(event: KeyboardEvent): void {
    const active = this.#window.document.activeElement;
    this.#fieldBeforeSave =
      TopologyKeys.#isSaveKey(event) && active instanceof HTMLElement && isTextField(active)
        ? active
        : undefined;
  }

  #handle(event: KeyboardEvent): void {
    this.#refocusAfterSave();
    this.#onHistoryKey(event);
    this.#onShortcutsKey(event);
  }

  /** The shell's save left the field to commit its draft; the visitor goes on typing there. */
  #refocusAfterSave(): void {
    const field = this.#fieldBeforeSave;
    this.#fieldBeforeSave = undefined;
    if (!field?.isConnected || this.#window.document.activeElement === field) return;
    field.focus({ preventScroll: true });
  }

  /** The canvas keys need the canvas's focus; undo and redo also work from a chrome control. */
  #onHistoryKey(event: KeyboardEvent): void {
    if (event.isComposing || event.defaultPrevented || !KeyPress.of(event).isUndoRedo()) return;
    if (this.#targets.startScreenShown()) return;
    if (isTextField(event.target) || TopologyKeys.#inPopup(event.target) || this.#modalOpen())
      return;
    const target = event.target;
    const onChrome =
      target instanceof Node &&
      this.#targets.chromeRoot.contains(target) &&
      !this.#targets.canvasSvg.contains(target);
    if (!onChrome) return;
    event.preventDefault();
    if (event.repeat) return;
    if (event.shiftKey || TopologyKeys.#historyLetter(event) === "y") this.#targets.redo();
    else if (this.#targets.canUndo()) this.#targets.undo();
  }

  #onShortcutsKey(event: KeyboardEvent): void {
    if (event.key !== SHORTCUTS_DIALOG_KEY || event.ctrlKey || event.metaKey || event.altKey)
      return;
    if (event.defaultPrevented || event.isComposing || isTextField(event.target)) return;
    if (TopologyKeys.#inPopup(event.target) || this.#modalOpen()) return;
    event.preventDefault();
    this.#targets.showShortcuts();
  }

  static #inPopup(target: EventTarget | null): boolean {
    return target instanceof Element && target.closest('[role="menu"], [role="dialog"]') !== null;
  }

  /** The typed letter decides (QWERTZ swaps Z and Y), as in the chrome's KeyPress.isUndoRedo. */
  static #historyLetter(event: KeyboardEvent): string {
    const ascii = event.key.length === 1 && event.key.charCodeAt(0) < 0x80;
    if (ascii) return event.key.toLowerCase();
    return event.code === "KeyZ" ? "z" : event.code === "KeyY" ? "y" : "";
  }

  static #isSaveKey(event: KeyboardEvent): boolean {
    if (!(event.metaKey || event.ctrlKey) || event.altKey || event.shiftKey) return false;
    return event.key.toLowerCase() === "s" && !event.isComposing;
  }
}

import { parseDSLWithDiagnostics } from "@miragon/wardley-dsl";
import { isTextField } from "@miragon/modeler-shell";
import { MapLinkCodec } from "./share-link.js";

/** The key that shows the keyboard shortcuts, beside Help › Keyboard shortcuts… */
export const SHORTCUTS_KEY = "?";

/** What the web app's own keys and paste reach of the app. */
export interface MapInputTarget {
  /** The map as text, to tell a pasted link to it from one to another map. */
  currentText(): string;
  /** Replaces the map with a pasted map or the map of a pasted link. */
  openText(text: string): Promise<void>;
  /** A pasted link that holds no readable map. */
  showBrokenLink(): void;
  /** The text of the open "Edit as OWM-DSL" or "View as JSON" dialog, which Cmd/Ctrl+S saves. */
  openTextDialog(): { text: string; mode: "dsl" | "json" } | undefined;
  saveText(text: string, mode: "dsl" | "json"): void;
  showShortcuts(): void;
  startScreenShown(): boolean;
}

/**
 * What the web app does on its own beyond the shell's keys: "?" shows the shortcuts, Cmd/Ctrl+S
 * in a text dialog saves the text shown there (also before it was applied), and OWM text or a
 * share link pasted onto the canvas opens it (undoable like any replacement).
 */
export class MapInput {
  readonly #window: Window;
  readonly #target: MapInputTarget;
  readonly #codec: MapLinkCodec;
  readonly #onKeydown = (event: KeyboardEvent): void => this.#key(event);
  readonly #onPaste = (event: ClipboardEvent): void => this.#paste(event);

  constructor(window: Window, codec: MapLinkCodec, target: MapInputTarget) {
    this.#window = window;
    this.#codec = codec;
    this.#target = target;
    window.addEventListener("keydown", this.#onKeydown);
    window.document.addEventListener("paste", this.#onPaste);
  }

  detach(): void {
    this.#window.removeEventListener("keydown", this.#onKeydown);
    this.#window.document.removeEventListener("paste", this.#onPaste);
  }

  /** A modal dialog, or a popover such as "Map size…" or the problems list. */
  #anyDialogOpen(): boolean {
    return (
      this.#window.document.querySelector('dialog[open], [role="dialog"]:not([hidden])') !== null
    );
  }

  #key(event: KeyboardEvent): void {
    const command = event.metaKey || event.ctrlKey;
    if (command && !event.altKey && !event.shiftKey && !event.isComposing) {
      // The shell saves the map, but not over a modal dialog: there the dialog's text is saved.
      if (event.key.toLowerCase() === "s" && !event.repeat) this.#saveTextDialog();
      return;
    }
    if (event.key !== SHORTCUTS_KEY || command || event.altKey || event.isComposing) return;
    if (event.defaultPrevented || isTextField(event.target) || this.#anyDialogOpen()) return;
    if (this.#target.startScreenShown()) return;
    event.preventDefault();
    this.#target.showShortcuts();
  }

  #saveTextDialog(): void {
    const open = this.#target.openTextDialog();
    if (open) this.#target.saveText(open.text, open.mode);
  }

  #paste(event: ClipboardEvent): void {
    if (event.defaultPrevented || this.#anyDialogOpen() || isTextField(event.target)) return;
    const text = event.clipboardData?.getData("text/plain") ?? "";
    if (!text.trim()) return;
    const link = MapLinkCodec.linkIn(text);
    if (link !== undefined) {
      event.preventDefault();
      void this.#openLink(link);
      return;
    }
    if (parseDSLWithDiagnostics(text).map.elements.length === 0) return;
    event.preventDefault();
    void this.#target.openText(text);
  }

  async #openLink(hash: string): Promise<void> {
    const text = await this.#codec.read(hash);
    if (text === null) this.#target.showBrokenLink();
    else if (text !== this.#target.currentText()) await this.#target.openText(text);
  }
}

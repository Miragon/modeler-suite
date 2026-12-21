/**
 * A text session as a binding: imports one after the other, the view kept across a re-import, no
 * echo, and the notation's own rules for the text that is written. A write says which text it
 * was made from, so that one made while a newer text of the file waits to be imported is dropped
 * by the session and never replaces that text. A file that moves keeps its binding: the session
 * of the new path takes the place of the old one, and the canvas is left as it is. A write that
 * was on its way to the old path when the file left it is answered by nobody: the text of the new
 * path says whether it landed, and where it did not, the binding says that it was dropped.
 */
import type { TextSession } from "@miragon/board-files";

import type { EmbeddableModeler, TextRules } from "../registry.js";
import type { EditorNotice, EditorState, ModelBinding } from "./types.js";

/** A binding to a text session that can go on with another one. */
export interface TextBinding extends ModelBinding {
  /**
   * The file has another path. With undefined the binding lets go of its session: it hears
   * nothing of it and writes nothing, and the canvas and the state stay as they are. With the
   * session of the new path it goes on: a text that draws what the canvas shows is not
   * imported, so the editor keeps its history, its view and what is selected; any other text
   * is imported as a change from outside is. The binding closes no session.
   */
  follow(next: TextSession | undefined): void;
}

interface BindingParts {
  readonly first: TextSession;
  readonly rules: ((modeler: EmbeddableModeler) => TextRules) | undefined;
  readonly modeler: EmbeddableModeler;
  readonly report: (state: EditorState) => void;
  readonly notice: ((notice: EditorNotice) => void) | undefined;
}

/**
 * One modeler bound to the text session of its file, and to the session of every path the file
 * moves to: the variables of the binding, as fields.
 */
class TextSessionBinding implements TextBinding {
  readonly ready: Promise<void>;
  readonly #parts: BindingParts;
  readonly #text: TextRules;
  /** undefined between two paths of a file that moves */
  #session: TextSession | undefined;
  /** the text the file has, as far as the canvas shows it: imported last or written last */
  #reconciled: string | undefined;
  /** why the file's text was refused; the canvas then shows `reconciled` */
  #problem: string | undefined;
  #gone = false;
  #bound = true;
  /** the canvas was changed while its file was between two paths, and nothing was written */
  #unwritten = false;
  /** a write went to the session, and the file has told no text since: nothing says it landed */
  #unconfirmed = false;
  /** such a write was on its way when the file left its path, and the old path answers no more */
  #leftBehind = false;
  #imports: Promise<void> = Promise.resolve();
  #waiting = false;
  readonly #offChange: () => void;
  readonly #offGesture: (() => void) | undefined;
  #offSession: Array<() => void>;

  constructor(parts: BindingParts) {
    const { first, rules, modeler } = parts;
    this.#parts = parts;
    this.#text = (rules ?? TextSessionBinding.#plainRules)(modeler);
    this.#session = first;
    this.#offChange = modeler.onContentChanged(() => {
      if (this.#bound && this.#session === undefined) this.#unwritten = true;
      else this.#write();
    });
    this.#offGesture = modeler.interaction?.onChange((active) => {
      if (active || !this.#waiting) return;
      this.#waiting = false;
      // never from the listener itself (the contract): behind whatever import is pending
      queueMicrotask(this.#later);
    });
    this.#offSession = this.#listen(first);
    this.ready = this.#enqueue();
  }

  follow(next: TextSession | undefined): void {
    if (!this.#bound) return;
    this.#leave();
    // the session that is left tells nothing more, also not that it dropped a write
    this.#leftBehind ||= this.#unconfirmed;
    this.#session = next;
    if (next === undefined) return;
    this.#offSession = this.#listen(next);
    // the file is there under its new path, whatever its old path said last
    if (this.#gone) {
      this.#gone = false;
      this.#tell();
    }
    this.#arrived();
  }

  unbind(): void {
    this.#bound = false;
    this.#offChange();
    this.#offGesture?.();
    this.#leave();
  }

  static #plainRules(modeler: EmbeddableModeler): TextRules {
    return {
      exported: () => modeler.exportText(),
      same: (text, reconciled) => text === reconciled,
    };
  }

  static #messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  #tell(): void {
    const { report } = this.#parts;
    if (this.#gone) report({ kind: "gone" });
    else if (this.#problem !== undefined) report({ kind: "invalid", message: this.#problem });
    else if (this.#reconciled !== undefined) report({ kind: "ok" });
  }

  #drawsTheCanvas(incoming: string, shown: string): boolean {
    if (incoming === shown) return true;
    try {
      return this.#text.same(incoming, shown);
    } catch {
      // rules that cannot read a text do not call it the same: the import says what is wrong
      return false;
    }
  }

  /** the canvas as a text of the file, where it is another one than the file has */
  #write(): void {
    const { notice } = this.#parts;
    const session = this.#session;
    if (!this.#bound || session === undefined || session.readOnly) return;
    if (this.#reconciled === undefined || this.#problem !== undefined) return;
    const base = this.#reconciled;
    const written = this.#text.exported(base);
    if (written === base) return;
    // before the write, which may be dropped at once and say so
    notice?.({ kind: "edited" });
    this.#reconciled = written;
    this.#unconfirmed = true;
    // Where the file has another text than `base` by now, the session drops this write. That
    // text was told here and its import waits, behind a gesture or behind another import: it
    // takes the canvas back to what the file has, and the person sees the change go.
    session.write(written, base);
  }

  readonly #show = async (): Promise<void> => {
    const { modeler, notice } = this.#parts;
    const session = this.#session;
    if (!this.#bound || session === undefined) return;
    // Read when the import starts, not when it was asked for: a text that waited behind a
    // gesture or behind another import lacks what this session has written since.
    const incoming = session.text();
    const waited = this.#unwritten;
    const left = this.#leftBehind;
    this.#unwritten = false;
    this.#leftBehind = false;
    // the canvas is held against the file's text here: a later drop is the session's to say
    this.#unconfirmed = false;
    if (
      this.#reconciled !== undefined &&
      this.#problem === undefined &&
      this.#drawsTheCanvas(incoming, this.#reconciled)
    ) {
      this.#reconciled = incoming;
      // what the person changed while the file had no path goes into the file now
      if (waited) this.#write();
      return;
    }
    // The file's text takes the place of that change: it has no text to be written on. The same
    // for a write the old path never took: the file moved under it, and nobody else says so.
    if (waited || left) notice?.({ kind: "dropped", reason: "crossed" });
    // L5: a re-import keeps the view the person has
    const view = this.#reconciled === undefined ? undefined : modeler.getViewState();
    try {
      await modeler.importText(incoming);
    } catch (error) {
      // L7: the last good canvas stays. It may not write: the text is being repaired elsewhere
      this.#problem = TextSessionBinding.#messageOf(error);
      if (this.#bound) this.#tell();
      return;
    }
    if (!this.#bound) return;
    this.#reconciled = incoming;
    this.#problem = undefined;
    this.#text.imported?.();
    if (view !== undefined) modeler.setViewState(view);
    this.#tell();
  };

  #enqueue(): Promise<void> {
    const step = this.#imports.then(this.#show);
    // a later import still runs after one whose report threw
    this.#imports = step.catch(() => undefined);
    return step;
  }

  readonly #later = (): void => {
    const { path } = this.#session ?? this.#parts.first;
    this.#enqueue().catch((error: unknown) => console.error("[board-host]", path, error));
  };

  /** the file may have another text than the canvas shows */
  readonly #arrived = (): void => {
    // a change from outside waits for the end of a gesture the person holds
    if (this.#parts.modeler.interaction?.active() === true) this.#waiting = true;
    else this.#later();
  };

  #listen(to: TextSession): Array<() => void> {
    const { notice } = this.#parts;
    return [
      to.onReplace(this.#arrived),
      to.onAvailable((available) => {
        this.#gone = !available;
        this.#tell();
      }),
      to.onDropped?.((reason) => notice?.({ kind: "dropped", reason })) ?? (() => undefined),
    ];
  }

  #leave(): void {
    for (const off of this.#offSession.splice(0)) off();
  }
}

export function bindTextSession(
  first: TextSession,
  rules?: ((modeler: EmbeddableModeler) => TextRules) | undefined,
): (
  modeler: EmbeddableModeler,
  report: (state: EditorState) => void,
  notice?: ((notice: EditorNotice) => void) | undefined,
) => TextBinding {
  return (modeler, report, notice) =>
    new TextSessionBinding({ first, rules, modeler, report, notice });
}

/**
 * The facade: what a host's `open()` hands the board at once. The board has no loading look and
 * no retry, so the editor of a model node is there from the first moment: it loads the notation's
 * code and the file's text, says inside the element what it waits for or what went wrong, follows
 * the file when it moves, and opens a file that was not there once the list of paths has it.
 */
import type { BoardFiles, DropReason, TextSession } from "@miragon/board-files";
import type { EmbeddedEditor, EmbeddedEditorContext } from "@miragon/board-renderer";

import {
  bindTextSession,
  type TextBinding,
  type EditorNotice,
  type EditorState,
} from "../binding/index.js";
import { EmbeddedModeler } from "../embed/index.js";
import { editorModules, type EditorEntry } from "../registry.js";
import type { EditorHandover, EditorVoice, MountedEditor } from "./handover.js";

/** the line of a file its modeler refuses, in a host that has an editor of its own for the file */
export const INVALID_TEXT =
  "This file cannot be shown as it is. Open it in its own editor to repair it.";

const STATE_TEXT: Record<Exclude<EditorState["kind"], "ok" | "invalid">, string> = {
  loading: "Loading…",
  gone: "This file is gone. The board keeps its place.",
  failed: "This file could not be opened.",
};

/** what a node says of a change that is not in its file, by the reason the files port gives */
export const DROPPED_TEXT: Readonly<Record<DropReason, string>> = {
  crossed:
    "Your last change was dropped: this file changed elsewhere at the same time. Make it again on what you see now.",
  "too-large":
    "Your last change was dropped: it would make this file too large for a board. Remove something, then make it again.",
  refused: "Your last change was dropped: this file could not be written. Make it again.",
};

/** how long a node says that a change was dropped, unless the person changes the model first */
export const DROPPED_NOTICE_MS = 15_000;

export interface OpenEditorOptions {
  entry: EditorEntry;
  files: BoardFiles;
  containHistoryKeys?: boolean | undefined;
  /**
   * The line of a file its modeler refuses: what the person can do about it in this host.
   * Absent: `INVALID_TEXT`, which is true only where the file has an editor of its own.
   */
  invalidText?: string | undefined;
  /**
   * One object for every editor of a board (`createEditorHandover`). With it a model whose file
   * moves keeps its editor: the board destroys this editor and opens the next one at the new
   * path, and the next one takes the modeler over as it is. Absent: the editor of a moved file
   * is made anew.
   */
  handover?: EditorHandover | undefined;
}

/**
 * The badge of a node's editor: what it waits for or what went wrong.
 */
class StatusBadge {
  readonly #badge: HTMLDivElement;

  constructor(
    private readonly element: HTMLElement,
    private readonly invalidText: string,
  ) {
    this.#badge = element.ownerDocument.createElement("div");
    this.#badge.className = "board-host-state";
    element.append(this.#badge);
  }

  static messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }

  readonly show = (state: EditorState): void => {
    const { element, invalidText } = this;
    const badge = this.#badge;
    element.dataset.embedState = state.kind === "ok" ? "ready" : state.kind;
    badge.hidden = state.kind === "ok";
    if (state.kind === "ok") badge.textContent = "";
    else if (state.kind === "failed") badge.textContent = `${STATE_TEXT.failed} ${state.message}`;
    else if (state.kind === "invalid") badge.textContent = invalidText;
    else badge.textContent = STATE_TEXT[state.kind];
    // what the modeler said of the text, for whoever repairs it
    if (state.kind === "invalid") badge.title = state.message;
    else badge.removeAttribute("title");
  };

  remove(): void {
    this.#badge.remove();
    delete this.element.dataset.embedState;
  }
}

/**
 * The line a node says once: a change of the person's that is not in the file. It goes with the
 * next change the person makes on the model, and by itself after `DROPPED_NOTICE_MS`.
 */
class NoticeLine {
  readonly #line: HTMLDivElement;
  #timer: ReturnType<typeof setTimeout> | undefined;

  constructor(element: HTMLElement) {
    const line = element.ownerDocument.createElement("div");
    line.className = "board-host-notice";
    line.setAttribute("role", "status");
    line.hidden = true;
    element.append(line);
    this.#line = line;
  }

  readonly #hide = (): void => {
    const line = this.#line;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    line.hidden = true;
    line.textContent = "";
    delete line.dataset.reason;
  };

  readonly say = (notice: EditorNotice): void => {
    const line = this.#line;
    this.#hide();
    if (notice.kind !== "dropped") return;
    line.dataset.reason = notice.reason;
    line.textContent = DROPPED_TEXT[notice.reason];
    line.hidden = false;
    this.#timer = setTimeout(this.#hide, DROPPED_NOTICE_MS);
  };

  remove(): void {
    this.#hide();
    this.#line.remove();
  }
}

/**
 * The editor of one model node, as `openEditor` hands it to the board: the variables of what
 * opens it, as fields.
 */
class HostEditor implements EmbeddedEditor {
  readonly ready: Promise<void>;
  readonly #badge: StatusBadge;
  readonly #words: NoticeLine;
  #mounted: MountedEditor | undefined;
  #session: TextSession | undefined;
  #ended = false;
  #wantsFocus = false;
  /** the file could not be opened: it may come later, and the list of paths says when */
  #unopened = false;
  /** where the node was sent when its file moved; the board destroys this editor for it */
  #sentTo: string | undefined;
  readonly #offMoved: () => void;
  readonly #offPaths: () => void;

  readonly #context: EmbeddedEditorContext;
  readonly #options: OpenEditorOptions;

  constructor(context: EmbeddedEditorContext, options: OpenEditorOptions) {
    this.#context = context;
    this.#options = options;
    const { element, path, nodeId } = context;
    const { files, entry, handover } = options;
    this.#badge = new StatusBadge(element, options.invalidText ?? INVALID_TEXT);
    this.#words = new NoticeLine(element);
    this.#badge.show({ kind: "loading" });

    this.#offMoved = files.onMoved((moves) => {
      const move = moves.find((one) => one.from === path);
      if (!move || this.#ended) return;
      this.#sentTo = move.to;
      context.relocate(move.to);
    });
    const kept = handover?.take(nodeId, path, entry.notation);
    const ready = (kept ? this.#takeOver(kept) : this.#mount()).catch((error: unknown) => {
      this.#failed(error);
      throw error;
    });
    // The board reads `ready` only of an editor whose node is still there: a failure that nobody
    // waits for is said in the element and is no unhandled rejection of the page.
    ready.catch(() => undefined);
    this.ready = ready;
    // A file that comes later, by a checkout or made beside the board: the board mounts no node
    // anew for it, so the editor asks again whenever the list changes and has its path. `ready`
    // stays as the first try settled it, and the element says what the last try came to.
    this.#offPaths = files.onPaths(() => {
      if (this.#ended || !this.#unopened || !files.paths().includes(path)) return;
      this.#unopened = false;
      this.#mount().catch(this.#failed);
    });
  }

  readonly release = (): void => this.#mounted?.inner.release();

  readonly focus = (): void => {
    this.#wantsFocus = true;
    this.#mounted?.inner.focus?.();
  };

  readonly destroy = (): void => {
    const { nodeId } = this.#context;
    const { handover } = this.#options;
    this.#ended = true;
    this.#offMoved();
    this.#offPaths();
    this.#words.remove();
    const mounted = this.#mounted;
    if (mounted && handover && this.#sentTo !== undefined) {
      // The node goes on at the path its file has now. The session of the old path ends
      // here; the modeler waits for the editor the board opens next.
      mounted.binding.follow(undefined);
      handover.leave(nodeId, this.#sentTo, mounted);
    } else {
      mounted?.inner.destroy();
    }
    this.#session?.close();
    this.#badge.remove();
  };

  #hear(voice: EditorVoice): void {
    voice.onState = this.#badge.show;
    voice.onNotice = this.#words.say;
  }

  /** the session of this path, closed again where the node went before it arrived */
  #openSession(): Promise<TextSession> {
    return this.#options.files.openText(this.#context.path).then(
      (opened) => {
        if (this.#ended) opened.close();
        else this.#session = opened;
        return opened;
      },
      (error: unknown) => {
        this.#unopened = true;
        throw error;
      },
    );
  }

  async #mount(): Promise<void> {
    const context = this.#context;
    const options = this.#options;
    const { entry } = options;
    // Kept apart from the code's load: a session that arrives after the load failed, or after the
    // node went, is still one this editor opened and has to close.
    const [module, opened] = await Promise.all([editorModules.load(entry), this.#openSession()]);
    if (this.#ended) return;
    const voice: EditorVoice = {
      state: { kind: "loading" },
      onState: undefined,
      onNotice: undefined,
    };
    this.#hear(voice);
    let binding: TextBinding | undefined;
    const inner = new EmbeddedModeler(context, {
      module,
      notation: entry.notation,
      bind(modeler, report, notice) {
        binding = bindTextSession(opened, module.text)(modeler, report, notice);
        return binding;
      },
      insets: entry.insets,
      containHistoryKeys: options.containHistoryKeys,
      onState(state) {
        voice.state = state;
        voice.onState?.(state);
      },
      onNotice: (notice) => voice.onNotice?.(notice),
    });
    if (binding === undefined) throw new Error("the editor was not bound to its file");
    this.#mounted = { notation: entry.notation, inner, binding, voice };
    if (this.#wantsFocus && context.armed()) inner.focus?.();
    return inner.ready;
  }

  /**
   * The modeler this node had under the path its file left: it stands in this element now and
   * goes on with the text of this path. A file that cannot be opened here after all leaves the
   * node as one whose file could not be opened.
   */
  async #takeOver(kept: MountedEditor): Promise<void> {
    kept.inner.rehome(this.#context);
    this.#mounted = kept;
    this.#hear(kept.voice);
    this.#badge.show(kept.voice.state);
    const opened = await this.#openSession().catch((error: unknown) => {
      if (this.#ended) return undefined;
      this.#mounted = undefined;
      kept.inner.destroy();
      this.#failed(error);
      return undefined;
    });
    if (opened !== undefined && !this.#ended) kept.binding.follow(opened);
  }

  readonly #failed = (error: unknown): void => {
    if (!this.#ended) this.#badge.show({ kind: "failed", message: StatusBadge.messageOf(error) });
  };
}

export function openEditor(
  context: EmbeddedEditorContext,
  options: OpenEditorOptions,
): EmbeddedEditor {
  return new HostEditor(context, options);
}

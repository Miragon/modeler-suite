/**
 * A model in a node, edited in place by an editor the host hands in: the node asks the host for
 * the editor of its file (`host.models.open`), gives it an element to fill, and moves that
 * element into the board's screen-space layer while the node is armed. The layer is a child of
 * the board outside its scaled viewport, so no ancestor of the armed editor carries a transform:
 * pointer math is exact and `position: fixed` popups work unpatched.
 *
 * - No view controller. The arm rules arm a node at board zoom exactly 1 and disarm it before a
 *   board zoom, so the armed host has the size of its preview and the editor's own view (its
 *   first fit, then whatever the person did) is never rescaled. With the rules off (`armzoom` off)
 *   this surface is not defined away from zoom 1: the host follows the node's rectangle and the
 *   picture in it is not brought in scale.
 * - Keys. An editor that binds its chrome keys on the document asks `context.armed()` whether
 *   they are its own: the answer is "this node is armed", so of N mounted editors only the armed
 *   one takes them.
 * - Ready and release are the editor's own (`EmbeddedEditor.ready`, `release()`): the board
 *   reads nothing off an editor's DOM.
 * - An editor is host code. What `release()`, `focus()`, `destroy()` or an `onArmedChange`
 *   listener throws is written to the board's log and the surface goes on: the node is armed or
 *   disarmed all the same, and the element of a destroyed editor is removed.
 */
import { useStoreApi } from "@xyflow/react";
import { useCallback, useLayoutEffect, useRef } from "react";

import type { EmbeddedEditor, EmbeddedEditorContext } from "../host/index.js";
import { useBoardContext, type SurfaceProps } from "../runtime/index.js";
import { Guarded, HostPlace, type OverlayRuntime } from "./place-host.js";

export type { OverlayRuntime };

/**
 * One editor of the surface, from the element it fills to the host's answer: the variables of the
 * surface's mount effect, as fields. A new path of the model is a new mount.
 */
class EditorMount {
  readonly element: HTMLDivElement;
  readonly current: OverlayRuntime;
  readonly ready: Promise<void>;
  readonly #armedListeners = new Set<(armed: boolean) => void>();
  readonly #guarded: Guarded;
  #cancelled = false;
  #settleReady!: () => void;
  #failReady!: (error: unknown) => void;

  constructor(
    parent: HTMLDivElement,
    private readonly parts: {
      readonly nodeId: string;
      readonly file: string;
      readonly latest: { readonly armed: boolean; readonly width: number; readonly height: number };
      readonly store: { relocate(id: string, file: string): void };
      readonly log: (line: string) => void;
    },
  ) {
    const { nodeId, latest, log } = parts;
    this.#guarded = new Guarded(log);
    const element = document.createElement("div");
    element.className = "board-engine";
    element.dataset.strategy = "overlay";
    element.dataset.armed = String(latest.armed);
    element.dataset.layout = "preview";
    parent.appendChild(element);
    this.element = element;

    const armedListeners = this.#armedListeners;
    const current: OverlayRuntime = {
      nodeId,
      strategy: "overlay",
      host: element,
      home: parent,
      editor: null,
      armed: latest.armed,
      zoom: 1,
      width: latest.width,
      height: latest.height,
      placed: null,
      armedChanged: () => {
        for (const listener of [...armedListeners]) {
          this.#guarded.run(`${nodeId}: an onArmedChange listener`, () => listener(current.armed));
        }
      },
    };
    this.current = current;
    this.ready = new Promise<void>((resolve, reject) => {
      this.#settleReady = resolve;
      this.#failReady = reject;
    });
  }

  /** what the host's editor is handed: its element, the arming, and the way to follow a rename */
  context(): EmbeddedEditorContext {
    const { nodeId, file, store } = this.parts;
    const { element, current } = this;
    const armedListeners = this.#armedListeners;
    return {
      nodeId,
      path: file,
      element,
      armed: () => current.armed,
      onArmedChange: (listener) => {
        armedListeners.add(listener);
        return () => void armedListeners.delete(listener);
      },
      // The model was renamed or moved: the board names it by its path, so the node follows. The new
      // `file` comes back as this component's prop, and the editor is mounted anew on it. Every
      // client that has the board open writes the same value
      relocate: (to) => {
        if (!this.#cancelled) store.relocate(nodeId, to);
      },
    };
  }

  whenInteractive(): Promise<void> {
    return this.ready.then(EditorMount.#nextFrame, () => undefined);
  }

  /** the host's answer: an editor, placed and focused while armed, or a failure in the element */
  dealWith(
    opened: Promise<EmbeddedEditor | undefined>,
    place: (current: OverlayRuntime) => void,
  ): Promise<void> {
    const { nodeId, file } = this.parts;
    const { element, current } = this;
    const failed = (error: unknown): void => {
      if (this.#cancelled) return;
      element.classList.add("board-engine--failed");
      element.textContent = error instanceof Error ? error.message : String(error);
      this.#failReady(error);
    };
    return opened.then((editor) => {
      if (editor === undefined) {
        failed(new Error(`${file} cannot be shown here`));
        return;
      }
      if (!EditorMount.isEditor(editor)) {
        failed(new Error(`${file}: the host returned no editor`));
        return;
      }
      if (this.#cancelled) {
        this.#guarded.editorCall(editor, "destroy", nodeId);
        return;
      }
      current.editor = editor;
      place(current);
      if (current.armed) this.#guarded.editorCall(editor, "focus", nodeId);
      editor.ready.then(this.#settleReady, this.#failReady);
    }, failed);
  }

  cancel(): void {
    this.#cancelled = true;
  }

  static #nextFrame(): Promise<void> {
    return new Promise((resolve) => requestAnimationFrame(() => resolve()));
  }

  /**
   * What a host's `open` resolved to is whatever the host returned. An editor has a `ready` to wait
   * for and the two calls the board makes on every editor.
   */
  static isEditor(answer: unknown): answer is EmbeddedEditor {
    if (typeof answer !== "object" || answer === null) return false;
    const { ready, release, destroy } = answer as Partial<Record<keyof EmbeddedEditor, unknown>>;
    return (
      typeof (ready as { then?: unknown } | null | undefined)?.then === "function" &&
      typeof release === "function" &&
      typeof destroy === "function"
    );
  }
}

/**
 * Answers true once the component that calls it goes away, with its node or with the whole board.
 * Called before the effect that mounts the editor, so that this cleanup runs first: a new path of
 * the model runs the mount effect's cleanup alone, and there the node stays armed.
 */
function useLeaving(): () => boolean {
  const leaving = useRef(false);
  useLayoutEffect(() => {
    leaving.current = false;
    return () => {
      leaving.current = true;
    };
  }, []);
  return useCallback(() => leaving.current, []);
}

export function OverlaySurface({ nodeId, file, armed, width, height }: SurfaceProps) {
  const { host, store, registerSurface, reportMount, askEditor, overlayLayer, log } =
    useBoardContext();
  const flow = useStoreApi();
  const slot = useRef<HTMLDivElement>(null);
  const runtime = useRef<OverlayRuntime | null>(null);
  const latest = useRef({ armed, width, height });
  useLayoutEffect(() => {
    latest.current = { armed, width, height };
  });
  const leaving = useLeaving();

  const place = useCallback(
    (current: OverlayRuntime): void => new HostPlace(flow, nodeId, log).at(current, overlayLayer()),
    [flow, nodeId, overlayLayer, log],
  );

  useLayoutEffect(() => {
    const parent = slot.current;
    if (!parent) return;
    const mount = new EditorMount(parent, { nodeId, file, latest: latest.current, store, log });
    const { element, current, ready } = mount;
    runtime.current = current;

    const context = mount.context();
    // the board is gone only once this answer was dealt with, also one that comes after the node went
    const answered = askEditor();
    let opened: Promise<EmbeddedEditor | undefined>;
    try {
      opened = Promise.resolve(host.models?.open(context));
    } catch (error) {
      opened = Promise.reject(error);
    }
    reportMount(nodeId);
    const unregister = registerSurface(nodeId, {
      ready,
      get engine() {
        return current;
      },
      whenInteractive: () => mount.whenInteractive(),
    });

    const dealtWith = mount.dealWith(opened, place);
    // what the answer's handling throws stays unhandled, as it was before the count
    void dealtWith.finally(answered);

    return () => {
      mount.cancel();
      unregister();
      // The node or the whole board goes while its model is edited: the editor ends what is open
      // first, still armed and still in the layer, as before any other end of the editing
      if (leaving() && current.armed)
        new Guarded(log).editorCall(current.editor, "release", nodeId);
      new Guarded(log).editorCall(current.editor, "destroy", nodeId);
      element.remove();
      runtime.current = null;
    };
  }, [host, store, nodeId, file, registerSurface, reportMount, askEditor, place, log, leaving]);

  useLayoutEffect(() => {
    const current = runtime.current;
    if (!current) return;
    current.width = width;
    current.height = height;
    if (armed !== current.armed) {
      // while the editor still shows its chrome and has the focus: the sheet hides both with the flag
      if (!armed) new Guarded(log).editorCall(current.editor, "release", nodeId);
      current.armed = armed;
      current.host.dataset.armed = String(armed);
      current.armedChanged();
    }
    place(current);
  }, [place, armed, width, height, nodeId, log]);

  useLayoutEffect(() => {
    // Every update of React Flow's store, synchronously: a pan (a new transform) and a move or
    // resize of the node (new internals). No render, and no write when nothing moved
    const off = flow.subscribe(() => {
      const current = runtime.current;
      if (current?.armed) place(current);
    });
    // the layer is attached by the board's first commit, which may come after this surface's
    const late = requestAnimationFrame(() => {
      const current = runtime.current;
      if (current?.armed) place(current);
    });
    return () => {
      off();
      cancelAnimationFrame(late);
    };
  }, [flow, place]);

  return (
    <div className="board-surface" data-surface="overlay">
      <div ref={slot} className="board-surface__slot" />
      {/* what stays in the node while its editor is in the layer above it */}
      {armed && (
        <div className="board-surface__placeholder">Editing in the layer above the board</div>
      )}
    </div>
  );
}

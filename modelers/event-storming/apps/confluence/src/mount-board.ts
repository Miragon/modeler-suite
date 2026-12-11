import "event-storming-ide-editor/zod-jitless";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "@miragon/modeler-shell/shell.css";
import { mergeStormText } from "@miragon/event-storming-renderer";
import type { FullScreenOptions } from "@miragon/modeler-shell";
import { mountIdeEditor } from "@miragon/modeler-shell/ide";
import { boardEditor } from "event-storming-ide-editor";
import type { BoardSignal } from "./board-signal.js";
import type { BoardStore } from "./board-store.js";
import type { ConfluenceBridge } from "./confluence-bridge.js";
import { confluenceEditorHost } from "./confluence-editor-host.js";

/**
 * Mounts the board editor on `store`. `fullScreen` gets the upload of a pending edit, which the
 * modal needs before it closes.
 */
export function mountBoard(
  bridge: ConfluenceBridge,
  store: BoardStore,
  fullScreen?: (flush: () => Promise<void>) => FullScreenOptions,
  signal?: BoardSignal,
) {
  let flush = (): Promise<void> => Promise.resolve();
  const host = confluenceEditorHost({
    bridge,
    store,
    merge: mergeStormText,
    signal,
    fullScreen: fullScreen?.(() => flush()),
  });
  flush = host.flush;
  return mountIdeEditor(host, boardEditor);
}

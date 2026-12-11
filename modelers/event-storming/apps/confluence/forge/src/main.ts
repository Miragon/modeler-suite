import { Modal, requestConfluence, showFlag, view } from "@forge/bridge";
import { boardAttachment, boardFileName } from "../../src/board-attachment.js";
import type { ConfluenceBridge, MacroLocation } from "../../src/confluence-bridge.js";
import { mountBoard } from "../../src/mount-board.js";

interface MacroContext {
  localId?: string;
  extension?: {
    content?: { id?: string };
    macro?: { localId?: string };
    /** What the inline macro hands the full screen modal it opens. */
    modal?: Partial<MacroLocation>;
  };
}

const context = (await view.getContext()) as MacroContext;
const inModal = context.extension?.modal !== undefined;

function macroLocation(): MacroLocation {
  const pageId = context.extension?.modal?.pageId ?? context.extension?.content?.id;
  const macroId =
    context.extension?.modal?.macroId ?? context.localId ?? context.extension?.macro?.localId;
  if (!pageId || !macroId) {
    throw new Error(`The macro's context has no page or macro id: ${JSON.stringify(context)}`);
  }
  return { pageId, macroId };
}

const forgeBridge: ConfluenceBridge = {
  requestConfluence: (path, init) => requestConfluence(path, init),
  showFlag: (severity, message) =>
    void showFlag(
      severity === "error"
        ? {
            id: `board-${Date.now()}`,
            title: "Event Storming board",
            description: message,
            type: "error",
          }
        : { id: `board-${Date.now()}`, title: message, type: "info", isAutoDismiss: true },
    ),
};

await view.theme.enable();
if (inModal) document.documentElement.dataset.macroMode = "fullscreen";

const location = macroLocation();
const store = boardAttachment(forgeBridge, location.pageId, boardFileName(location));
export const editor = mountBoard(forgeBridge, store, (flush) => ({
  active: inModal,
  toggle: inModal
    ? async () => {
        await flush();
        await view.close();
      }
    : () =>
        void new Modal({
          resource: "editor",
          size: "max",
          closeOnEscape: false,
          context: location,
        }).open(),
}));

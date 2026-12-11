import { Modal, requestConfluence, showFlag, view } from "@forge/bridge";
import { boardCustomContent } from "../../src/board-custom-content.js";
import type { ConfluenceBridge } from "../../src/confluence-bridge.js";
import { mountBoard } from "../../src/mount-board.js";

/**
 * One editor, three places: the board's own view (custom content), the macro that embeds a board
 * in a page (its settings hold the board's id), and the macro's full screen modal.
 */
interface BoardContext {
  extension?: {
    type?: string;
    content?: { id?: string };
    config?: { contentId?: string };
    modal?: { contentId?: string };
  };
}

const context = (await view.getContext()) as BoardContext;
const inModal = context.extension?.modal !== undefined;
const inMacro = context.extension?.type === "macro";
const contentId = inModal
  ? context.extension?.modal?.contentId
  : inMacro
    ? context.extension?.config?.contentId
    : context.extension?.content?.id;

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

if (!contentId) {
  if (!inMacro)
    throw new Error(`The board's context has no content id: ${JSON.stringify(context)}`);
  document.getElementById("app")?.replaceWith(
    Object.assign(document.createElement("p"), {
      className: "macro-hint",
      textContent: "Choose a board in this macro's settings (the pencil while you edit the page).",
    }),
  );
} else {
  document.documentElement.dataset.macroMode = inModal
    ? "fullscreen"
    : inMacro
      ? "macro"
      : "content";
  /** The content area has no height of its own for a frame that is as high as its content. */
  document.documentElement.style.setProperty(
    "--board-content-height",
    `${Math.max(480, window.screen.availHeight - 220)}px`,
  );
  const store = boardCustomContent(forgeBridge, contentId);
  /** In a page the board can open larger; its own view fills the content area already. */
  mountBoard(
    forgeBridge,
    store,
    inMacro || inModal
      ? (flush) => ({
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
                  context: { contentId },
                }).open(),
        })
      : undefined,
  );
}

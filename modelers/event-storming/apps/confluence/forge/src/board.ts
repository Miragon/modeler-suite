import { Modal, realtime, requestConfluence, showFlag, view } from "@forge/bridge";
import { boardChannel } from "../../src/board-channel.js";
import type { BoardSignal } from "../../src/board-signal.js";
import { boardCustomContent } from "../../src/board-custom-content.js";
import { boardPreviewAttachment } from "../../src/board-preview-attachment.js";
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
  showFlag: (severity, message, action) => {
    const id = `board-${Date.now()}`;
    const flag = showFlag(
      severity === "error"
        ? {
            id,
            title: "Event Storming board",
            description: message,
            type: "error",
            ...(action
              ? {
                  actions: [
                    {
                      text: action.text,
                      onClick: () => {
                        action.onClick();
                        void flag.close();
                      },
                    },
                  ],
                }
              : {}),
          }
        : { id, title: message, type: "info", isAutoDismiss: true },
    );
  },
};

/** Forge Realtime between the board's open copies and the app's MCP tools (`boardChannel`). */
function realtimeSignal(boardId: string): BoardSignal {
  const channel = boardChannel(boardId);
  return {
    announce: (version) => {
      realtime.publishGlobal(channel, { version }).catch((error: unknown) => {
        console.warn("event-storming-confluence: realtime publish failed", error);
      });
    },
    listen: (onVersion) => {
      const subscription = realtime.subscribeGlobal(channel, (payload) => {
        const version = typeof payload === "object" ? payload.version : undefined;
        if (typeof version === "number") onVersion(version);
      });
      return () => void subscription.then((active) => active.unsubscribe());
    },
  };
}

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
  mountBoard({
    bridge: forgeBridge,
    store,
    fullScreen:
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
    signal: realtimeSignal(contentId),
    preview: boardPreviewAttachment(forgeBridge, contentId),
  });
}

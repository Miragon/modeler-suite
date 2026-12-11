import { boardCustomContent } from "../board-custom-content.js";
import { boardPreviewAttachment } from "../board-preview-attachment.js";
import { boardChannel } from "../board-channel.js";
import type { BoardSignal } from "../board-signal.js";
import type { ConfluenceBridge, FlagAction } from "../confluence-bridge.js";
import { mountBoard } from "../mount-board.js";

/**
 * The fake of `@forge/bridge` for the local harness: the board's id comes from the URL, the REST
 * calls go to the harness server, which answers like Confluence's custom content API.
 */
const params = new URLSearchParams(location.search);
document.documentElement.setAttribute("data-color-mode", params.get("theme") ?? "light");

/** A flag's button lives on the fake page; its click comes back as a message with the flag's id. */
const flagActions = new Map<string, FlagAction>();
window.addEventListener("message", (event: MessageEvent<{ type?: string; flagId?: string }>) => {
  if (event.data?.type === "harness-flag-action")
    flagActions.get(event.data.flagId ?? "")?.onClick();
});

const harnessBridge: ConfluenceBridge = {
  requestConfluence: (path, init) => fetch(path, init),
  showFlag: (severity, message, action) => {
    const flagId = crypto.randomUUID();
    if (action) flagActions.set(flagId, action);
    window.parent.postMessage(
      { type: "harness-flag", severity, message, flagId, actionText: action?.text },
      "*",
    );
    (severity === "error" ? console.error : console.info)(`[flag] ${message}`);
  },
};

/** Forge Realtime's stand-in: every frame of the board in this browser, other tabs included. */
function broadcastSignal(boardId: string): BoardSignal {
  const channel = new BroadcastChannel(boardChannel(boardId));
  return {
    announce: (version) => channel.postMessage({ version }),
    listen: (onVersion) => {
      const listener = (event: MessageEvent<{ version?: unknown }>) => {
        if (typeof event.data?.version === "number") onVersion(event.data.version);
      };
      channel.addEventListener("message", listener);
      return () => channel.removeEventListener("message", listener);
    },
  };
}

/** The harness's stand-in for Forge's full screen modal: the fake page opens a second frame. */
const inModal = params.get("modal") === "1";
if (inModal) document.documentElement.dataset.macroMode = "fullscreen";

const boardId = params.get("board") ?? "demo-board";
const store = boardCustomContent(harnessBridge, boardId);
export const editor = mountBoard({
  bridge: harnessBridge,
  store,
  fullScreen: (flush) => ({
    active: inModal,
    toggle: async () => {
      if (inModal) await flush();
      window.parent.postMessage(
        { type: inModal ? "harness-close-modal" : "harness-open-modal" },
        "*",
      );
    },
  }),
  signal: broadcastSignal(boardId),
  preview: boardPreviewAttachment(harnessBridge, boardId),
});

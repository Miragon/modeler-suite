import { boardAttachment, boardFileName } from "../board-attachment.js";
import type { ConfluenceBridge } from "../confluence-bridge.js";
import { mountBoard } from "../mount-board.js";

/**
 * The fake of `@forge/bridge` for the local harness: the page and macro come from the URL, the
 * REST calls go to the harness server, which answers like Confluence's attachment API.
 */
const params = new URLSearchParams(location.search);
document.documentElement.setAttribute("data-color-mode", params.get("theme") ?? "light");

const macro = {
  pageId: params.get("page") ?? "demo-page",
  macroId: params.get("macro") ?? "board-1",
};

const harnessBridge: ConfluenceBridge = {
  requestConfluence: (path, init) => fetch(path, init),
  showFlag: (severity, message) => {
    window.parent.postMessage({ type: "harness-flag", severity, message }, "*");
    (severity === "error" ? console.error : console.info)(`[flag] ${message}`);
  },
};

/** The harness's stand-in for Forge's full screen modal: the fake page opens a second frame. */
const inModal = params.get("modal") === "1";
if (inModal) document.documentElement.dataset.macroMode = "fullscreen";

const store = boardAttachment(harnessBridge, macro.pageId, boardFileName(macro));
export const editor = mountBoard(harnessBridge, store, (flush) => ({
  active: inModal,
  toggle: async () => {
    if (inModal) await flush();
    window.parent.postMessage(
      { type: inModal ? "harness-close-modal" : "harness-open-modal" },
      "*",
    );
  },
}));

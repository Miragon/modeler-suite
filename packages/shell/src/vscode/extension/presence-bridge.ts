import { presenceCanvasOf, type PresencePeer } from "../../core/index.js";
import type * as DesignIq from "../design-iq/design-iq-api.js";
import {
  PRESENCE_PEERS_MESSAGE_TYPE,
  PRESENCE_PUBLISH_MESSAGE_TYPE,
  type DocumentHostMessage,
  type TypedMessage,
} from "../protocol.js";
import type { DisposableLike, EditorWebviewPanelLike, UriLike, VsCodeEditorLike } from "./types.js";

/** designIQ's extension, whose `activate()` resolves to `DesignIq.DesignIqExports`. */
export const DESIGN_IQ_EXTENSION_ID = "miragon-gmbh.design-iq";

/** `registerModelerEditor`'s `presence`: the editor shows designIQ's peers and shares its own selection. */
export interface ModelerEditorPresenceOptions {
  /** The peers' pointers, and this editor's own for them; default only the selections. */
  cursors?: boolean | undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isDocumentPresence(value: unknown): value is DesignIq.DocumentPresence {
  return (
    isRecord(value) &&
    typeof value.publish === "function" &&
    typeof value.onPeers === "function" &&
    typeof value.dispose === "function"
  );
}

/**
 * designIQ's handle on the room of `uri`, by the recipe of `design-iq-api.d.ts`: designIQ is
 * activated only for a `designiq:` document, an active designIQ is asked about any document, and
 * every miss (no extension, no exports, no `v1`, a rejected activation, no handle) is `undefined`.
 */
export async function lookUpDesignIqPresence(
  vscode: Pick<VsCodeEditorLike, "extensions">,
  uri: UriLike,
): Promise<DesignIq.DocumentPresence | undefined> {
  try {
    const extension = vscode.extensions?.getExtension(DESIGN_IQ_EXTENSION_ID);
    if (!extension || (!extension.isActive && uri.scheme !== "designiq")) return undefined;
    const exported = extension.isActive
      ? extension.exports
      : await Promise.resolve(extension.activate()).then(undefined, () => undefined);
    const api = isRecord(exported) && isRecord(exported.v1) ? exported.v1 : undefined;
    if (typeof api?.presence !== "function") return undefined;
    const handle: unknown = (api as unknown as DesignIq.DesignIqApiV1).presence(uri);
    return isDocumentPresence(handle) ? handle : undefined;
  } catch {
    return undefined;
  }
}

/** The bridge of one editor; its owner hands it every message of the page. */
export interface PresenceBridge extends DisposableLike {
  /**
   * A message of the page: `ready` and `presence.publish` concern the bridge. It takes no listener
   * of its own, so a panel (or a test's fake) that keeps a single message listener still works.
   */
  receive(message: TypedMessage): void;
}

/**
 * One editor's part in designIQ's presence: one handle per editor, disposed with it. The handle
 * publishes while the panel is visible and withdraws (`publish(null)`) while it is hidden; losing
 * the focus withdraws nothing. The page's peers are posted while the panel is visible, again when
 * it becomes visible and after every `ready`, as a hidden or reloaded webview misses messages.
 * While the editor holds no handle it looks again whenever the panel becomes visible: a restored
 * window can open the editor before designIQ is active.
 */
export function connectPresenceBridge(
  vscode: Pick<VsCodeEditorLike, "extensions">,
  uri: UriLike,
  panel: EditorWebviewPanelLike,
  options: ModelerEditorPresenceOptions,
): PresenceBridge {
  let handle: DesignIq.DocumentPresence | undefined;
  let peerSubscription: DisposableLike | undefined;
  let lookingUp = false;
  let lookAgain = false;
  let closed = false;
  let peers: PresencePeer[] = [];
  let local: DesignIq.PublishedCanvas | null = null;
  let wasVisible = panel.visible;

  const postPeers = (): void => {
    if (!handle || !panel.visible) return;
    void panel.webview.postMessage({
      type: PRESENCE_PEERS_MESSAGE_TYPE,
      peers,
      cursors: options.cursors === true,
    } satisfies DocumentHostMessage);
  };
  const publish = (): void => handle?.publish(panel.visible ? local : null);

  async function lookUp(): Promise<void> {
    if (handle || closed) return;
    if (lookingUp) {
      lookAgain = true;
      return;
    }
    lookingUp = true;
    lookAgain = false;
    const found = await lookUpDesignIqPresence(vscode, uri);
    lookingUp = false;
    // a disposed panel throws on every read
    if (closed) return found?.dispose();
    if (!found) {
      // the panel came back while designIQ was still activating, which can have changed the answer
      if (lookAgain && panel.visible) return lookUp();
      return;
    }
    handle = found;
    peerSubscription = found.onPeers(
      (next) => {
        peers = next;
        postPeers();
      },
      options.cursors ? { cursors: true } : {},
    );
    publish();
  }

  const subscriptions: DisposableLike[] = [
    panel.onDidChangeViewState((event) => {
      const visible = event.webviewPanel.visible;
      if (visible === wasVisible) return;
      wasVisible = visible;
      if (!visible) return handle?.publish(null);
      // the pointer that was kept is where it stood before the panel went
      if (local?.cursor) local = { selection: local.selection };
      if (!handle) return void lookUp();
      publish();
      postPeers();
    }),
  ];
  void lookUp();

  return {
    receive(message) {
      if (closed) return;
      if (message.type === "ready") {
        // a reloaded page starts with nothing selected and posts its canvas only once it has one
        if (local) {
          local = null;
          publish();
        }
        return postPeers();
      }
      if (message.type !== PRESENCE_PUBLISH_MESSAGE_TYPE) return;
      local = presenceCanvasOf(message.canvas);
      // an editor registered without pointers shares none, whatever its page sends
      if (local?.cursor && !options.cursors) local = { selection: local.selection };
      if (panel.visible) handle?.publish(local);
    },
    dispose() {
      if (closed) return;
      closed = true;
      for (const subscription of subscriptions.splice(0)) subscription.dispose();
      peerSubscription?.dispose();
      handle?.dispose();
      handle = undefined;
    },
  };
}

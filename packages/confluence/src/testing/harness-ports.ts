import { ModelId } from "../core/model-id.js";
import { ModelVersion } from "../core/model-version.js";
import type { ModelChannel } from "../core/ports.js";
import { ConfluenceClient } from "../confluence/confluence-client.js";
import { CustomContentModel } from "../confluence/custom-content-models.js";
import { PictureAttachment } from "../confluence/picture-attachment.js";
import type { ConfluenceFlags, FlagAction } from "../browser/flags.js";
import type { FullScreenOptions } from "@miragon/modeler-shell";

/**
 * Forge's stand-ins for an editor frame in the local harness: the model's id from the URL, REST
 * calls to the harness server (which answers like Confluence's custom content API), Forge Realtime
 * as a `BroadcastChannel`, flags and the full screen modal on the fake page around the frame.
 */
export function harnessPorts() {
  const params = new URLSearchParams(location.search);
  document.documentElement.setAttribute("data-color-mode", params.get("theme") ?? "light");
  const id = ModelId.of(params.get("model") ?? "demo-model");
  const client = new ConfluenceClient((path, init) => fetch(path, init));
  const inModal = params.get("modal") === "1";
  if (inModal) document.documentElement.dataset["macroMode"] = "fullscreen";
  return {
    repository: new CustomContentModel(client, id),
    pictures: new PictureAttachment(client, id),
    channel: broadcastChannel(id),
    flags: pageFlags(),
    fullScreen: (flush: () => Promise<void>): FullScreenOptions => ({
      active: inModal,
      toggle: async () => {
        if (inModal) await flush();
        window.parent.postMessage(
          { type: inModal ? "harness-close-modal" : "harness-open-modal" },
          "*",
        );
      },
    }),
  };
}

/** Forge Realtime's stand-in: every frame of the model in this browser, other tabs included. */
function broadcastChannel(id: ModelId): ModelChannel {
  const channel = new BroadcastChannel(id.realtimeChannel());
  return {
    announce: (version) => channel.postMessage({ version: version.number }),
    listen: (onVersion) => {
      const listener = (event: MessageEvent<{ version?: unknown }>) => {
        if (typeof event.data?.version === "number") onVersion(ModelVersion.of(event.data.version));
      };
      channel.addEventListener("message", listener);
      return () => channel.removeEventListener("message", listener);
    },
  };
}

/** Flags on the fake page; a flag's button comes back as a message with the flag's id. */
function pageFlags(): ConfluenceFlags {
  const actions = new Map<string, FlagAction>();
  window.addEventListener("message", (event: MessageEvent<{ type?: string; flagId?: string }>) => {
    if (event.data?.type === "harness-flag-action") actions.get(event.data.flagId ?? "")?.onClick();
  });
  return {
    show: (severity, message, action) => {
      const flagId = crypto.randomUUID();
      if (action) actions.set(flagId, action);
      window.parent.postMessage(
        { type: "harness-flag", severity, message, flagId, actionText: action?.text },
        "*",
      );
      (severity === "error" ? console.error : console.info)(`[flag] ${message}`);
    },
  };
}

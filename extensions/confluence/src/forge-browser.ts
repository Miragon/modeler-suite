import { realtime, requestConfluence, showFlag } from "@forge/bridge";
import {
  ConfluenceClient,
  ContentType,
  ModelVersion,
  type ConfluenceFlags,
  type ConfluenceNotation,
  type ModelChannel,
  type ModelId,
} from "@miragon/modeler-confluence";

declare const __APP_ID__: string;

/** Confluence as the user of the frame: `requestConfluence` of `@forge/bridge`. */
export const forgeClient = new ConfluenceClient((path, init) => requestConfluence(path, init));

/** The content type of a notation's models in the environment the frame runs in. */
export const contentTypeOf = (notation: ConfluenceNotation, environmentId: string) =>
  new ContentType(__APP_ID__, environmentId, notation.moduleKey);

/** Atlassian's flags; an error flag can carry one button. */
export function forgeFlags(title: string): ConfluenceFlags {
  return {
    show(severity, message, action) {
      const id = `modeler-${Date.now()}`;
      if (severity === "info") {
        showFlag({ id, title: message, type: "info", isAutoDismiss: true });
        return;
      }
      const flag = showFlag({
        id,
        title,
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
      });
    },
  };
}

/** Forge Realtime on the model's global channel, which the MCP tools publish on too. */
export function forgeChannel(id: ModelId): ModelChannel {
  const channel = id.realtimeChannel();
  return {
    announce: (version) => {
      realtime.publishGlobal(channel, { version: version.number }).catch((error: unknown) => {
        console.warn("modeler-confluence: realtime publish failed", error);
      });
    },
    listen: (onVersion) => {
      const subscription = realtime.subscribeGlobal(channel, (payload) => {
        const version = typeof payload === "object" ? payload.version : undefined;
        if (typeof version === "number") onVersion(ModelVersion.of(version));
      });
      return () => void subscription.then((active) => active.unsubscribe());
    },
  };
}

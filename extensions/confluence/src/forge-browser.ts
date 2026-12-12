import { realtime, requestConfluence, showFlag } from "@forge/bridge";
import {
  ConfluenceClient,
  ContentType,
  ModelVersion,
  type ConfluenceFlags,
  type ConfluenceNotation,
  type FlagAction,
  type ModelChannel,
  type ModelId,
} from "@miragon/modeler-confluence";

declare const __APP_ID__: string;

/**
 * Atlassian's flags; an error flag can carry one button, which also closes it.
 */
export class ForgeFlags implements ConfluenceFlags {
  readonly #title: string;

  constructor(title: string) {
    this.#title = title;
  }

  show(severity: "info" | "error", message: string, action?: FlagAction): void {
    const id = `modeler-${Date.now()}`;
    if (severity === "info") {
      showFlag({ id, title: message, type: "info", isAutoDismiss: true });
      return;
    }
    const flag = showFlag({
      id,
      title: this.#title,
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
  }
}

/**
 * Forge Realtime on the model's global channel, which the MCP tools publish on too.
 */
export class ForgeRealtimeChannel implements ModelChannel {
  readonly #channel: string;

  constructor(id: ModelId) {
    this.#channel = id.realtimeChannel();
  }

  announce(version: ModelVersion): void {
    realtime.publishGlobal(this.#channel, { version: version.number }).catch((error: unknown) => {
      console.warn("modeler-confluence: realtime publish failed", error);
    });
  }

  listen(onVersion: (version: ModelVersion) => void): () => void {
    const subscription = realtime.subscribeGlobal(this.#channel, (payload) => {
      const version = typeof payload === "object" ? payload.version : undefined;
      if (typeof version === "number") onVersion(ModelVersion.of(version));
    });
    return () => void subscription.then((active) => active.unsubscribe());
  }
}

/**
 * Confluence from a Custom UI frame: as the frame's user, in the environment it runs in.
 */
export class ForgeBrowser {
  readonly client = new ConfluenceClient((path, init) => requestConfluence(path, init));
  readonly #environmentId: string | undefined;

  constructor(environmentId?: string) {
    this.#environmentId = environmentId;
  }

  /** The content type of a notation's models in this installation; needs the environment. */
  contentTypeOf(notation: ConfluenceNotation): ContentType {
    if (!this.#environmentId) throw new Error("The frame's context names no environment");
    return new ContentType(__APP_ID__, this.#environmentId, notation.moduleKey);
  }
}

import { type ModelId, ModelVersion, type ModelChannel } from "../core/index.js";

/**
 * Forge Realtime's stand-in: every frame of a model in this browser, other tabs included.
 */
export class BroadcastModelChannel implements ModelChannel {
  readonly #channel: BroadcastChannel;

  constructor(id: ModelId) {
    this.#channel = new BroadcastChannel(id.realtimeChannel());
  }

  announce(version: ModelVersion): void {
    this.#channel.postMessage({ version: version.number });
  }

  listen(onVersion: (version: ModelVersion) => void): () => void {
    const listener = (event: MessageEvent<{ version?: unknown }>) => {
      if (typeof event.data?.version === "number") onVersion(ModelVersion.of(event.data.version));
    };
    this.#channel.addEventListener("message", listener);
    return () => this.#channel.removeEventListener("message", listener);
  }
}

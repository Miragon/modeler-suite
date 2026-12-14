/**
 * The modeler's own preferences in the frame's storage, when Confluence gives the frame one.
 */
export class FrameStorage {
  static readonly #PREFIX = "miragon.modeler.";

  read(key: string): unknown {
    try {
      const raw = localStorage.getItem(FrameStorage.#PREFIX + key);
      return raw === null ? undefined : (JSON.parse(raw) as unknown);
    } catch {
      return undefined;
    }
  }

  write(key: string, value: unknown): void {
    try {
      localStorage.setItem(FrameStorage.#PREFIX + key, JSON.stringify(value));
    } catch {
      // A frame without storage keeps the preference for the session only.
    }
  }
}

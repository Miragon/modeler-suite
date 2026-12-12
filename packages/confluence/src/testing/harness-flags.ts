import type { ConfluenceFlags, FlagAction } from "../browser/flags.js";

/**
 * Flags on the fake page around the frame; a flag's button comes back as a message with its id.
 */
export class HarnessFlags implements ConfluenceFlags {
  readonly #actions = new Map<string, FlagAction>();

  constructor() {
    window.addEventListener(
      "message",
      (event: MessageEvent<{ type?: string; flagId?: string }>) => {
        if (event.data?.type === "harness-flag-action") {
          this.#actions.get(event.data.flagId ?? "")?.onClick();
        }
      },
    );
  }

  show(severity: "info" | "error", message: string, action?: FlagAction): void {
    const flagId = crypto.randomUUID();
    if (action) this.#actions.set(flagId, action);
    window.parent.postMessage(
      { type: "harness-flag", severity, message, flagId, actionText: action?.text },
      "*",
    );
    (severity === "error" ? console.error : console.info)(`[flag] ${message}`);
  }
}

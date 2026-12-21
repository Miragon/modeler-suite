import type { EditRefusedEvent } from "@miragon/c4-renderer";

/**
 * A refused edit as its toast (guide §9): info where it explains a rule the edit would break,
 * danger where the edit went wrong, as for a refusal that names no level.
 */
export class RefusalToast {
  readonly status: "info" | "danger";
  readonly text: string;

  constructor({ message, level }: EditRefusedEvent) {
    this.status = level ?? "danger";
    this.text = message;
  }
}

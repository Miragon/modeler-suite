/**
 * What makes an embedded model show up in a page's PDF and Word export: the export cannot render
 * the macro's frame, so Confluence calls the macro's `adfExport` function with this payload, and
 * `PageExport` answers with the model's picture and outline for the id read here. Where the
 * payload keeps the macro's settings is undocumented for Custom UI macros, so any `config` counts.
 */
export class MacroExportPayload {
  static readonly #MAX_DEPTH = 6;
  readonly #payload: unknown;

  constructor(payload: unknown) {
    this.#payload = payload;
  }

  /** The id of the model the macro embeds, or nothing for a macro without one. */
  modelId(): string | undefined {
    return MacroExportPayload.#find(this.#payload, 0);
  }

  static #find(value: unknown, depth: number): string | undefined {
    if (typeof value !== "object" || value === null || depth > MacroExportPayload.#MAX_DEPTH) {
      return undefined;
    }
    const record = value as Record<string, unknown>;
    const config = record["config"] as { contentId?: unknown } | undefined;
    if (typeof config?.contentId === "string") return config.contentId;
    for (const child of Object.values(record)) {
      const found = MacroExportPayload.#find(child, depth + 1);
      if (found) return found;
    }
    return undefined;
  }
}

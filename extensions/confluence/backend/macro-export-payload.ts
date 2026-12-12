/**
 * The payload Confluence hands a macro's `adfExport` function. Where it carries the macro's
 * settings is not documented for Custom UI macros, so the model id is looked for in any `config`.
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

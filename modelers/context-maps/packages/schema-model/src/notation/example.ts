import { ContextMap } from "../context-map.js";
import { parseDocumentText } from "../schema.js";
import { serializeDocumentText } from "../serialize.js";
import type { CmDocument } from "../types.js";

/** The bundled example map. */
export class ExampleMap {
  constructor(private readonly example: CmDocument) {}

  text(): string {
    return serializeDocumentText(this.example);
  }

  /** Fills only an empty map and keeps what the file holds, so it needs no confirmation (guide §13.5). */
  insertInto(documentText: string): string {
    const parsed = parseDocumentText(documentText);
    if (!parsed.ok) return documentText;
    const map = parsed.document;
    if (!ContextMap.of(map).isEmpty()) return documentText;
    const text = serializeDocumentText({
      ...map,
      contexts: this.example.contexts,
      relationships: this.example.relationships,
    });
    return documentText.includes("\r\n") ? text.replace(/\n/g, "\r\n") : text;
  }
}

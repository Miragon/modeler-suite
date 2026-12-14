import { parseDocument, type TtDocument } from "@miragon/team-topologies-schema-model";

/**
 * The document text as the contract reads it: blank text is a new, empty diagram (a file just
 * created in an editor), anything else must be a valid document. A module of its own, without
 * diagram-js, so the merge runs where nothing is drawn (Forge's functions).
 */
export function parseDocumentText(text: string): TtDocument {
  const result = parseDocument(text.trim() === "" ? {} : JSON.parse(text));
  if (!result.ok) throw new Error(result.error);
  return result.document;
}

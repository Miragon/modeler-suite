import type { CmDocument } from "@miragon/context-maps-schema-model";

/** A document a test may change in place before it imports it. */
export type Draft<T> = { -readonly [K in keyof T]: Draft<T[K]> };

/** A copy of the document that the test may change in place. */
export function draft(document: CmDocument): Draft<CmDocument> {
  return structuredClone(document) as Draft<CmDocument>;
}

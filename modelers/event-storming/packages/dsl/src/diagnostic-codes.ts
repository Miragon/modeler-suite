/**
 * One code per kind of finding `parseDSLWithDiagnostics` reports. A code stays as it is while the
 * message's words may change, so a program switches on the code and shows the message to people.
 * The five `*-unknown` / `*-unreadable` codes of a line that stays in the file share one message:
 * the reader learns that the line stays, a program learns why.
 */
export const PARSE_DIAGNOSTIC_CODES = [
  "style-unknown",
  "level-unknown",
  "sticky-unreadable",
  "note-unreadable",
  "drawing-unreadable",
  "id-unreadable",
  "id-reserved",
  "id-duplicate",
  "pin-not-allowed",
  "size-not-allowed",
  "align-not-allowed",
  "size-unreadable",
  "align-unreadable",
  "pin-host-not-found",
  "pin-host-not-allowed",
  "arrow-source-not-found",
  "arrow-target-not-found",
  "arrow-end-not-allowed",
] as const;

export type ParseDiagnosticCode = (typeof PARSE_DIAGNOSTIC_CODES)[number];

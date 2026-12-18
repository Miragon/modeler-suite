export { parseDSL, parseDSLWithDiagnostics } from "./parser.js";
export type { ParseDiagnostic, ParseResult } from "./parser.js";
export { PARSE_DIAGNOSTIC_CODES } from "./diagnostic-codes.js";
export type { ParseDiagnosticCode } from "./diagnostic-codes.js";
export { serializeDSL } from "./serializer.js";
export { newModelText } from "./new-model.js";
export { boardToJSON, boardFromJSON, loadBoard } from "./json.js";

// The parser's id allocation, for a host that derives the ids the canvas gives a board's elements
export { IdAllocator, STICKY_ID_PREFIXES } from "./ids.js";

// Lexer helpers (for advanced consumers / tests)
export { parseCoords, slug, keywordOf } from "./lexer.js";
export type { ParsedCoords } from "./lexer.js";

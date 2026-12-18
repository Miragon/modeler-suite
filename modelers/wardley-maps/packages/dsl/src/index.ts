export { parseDSL, parseDSLWithDiagnostics, parseDSLWithSourceMap } from "./parser.js";
export type { ParseResult, SourceMap, UrlAddress } from "./parser.js";
export { PARSE_DIAGNOSTIC_CODES } from "./diagnostics.js";
export type { ParseDiagnostic, ParseDiagnosticCode } from "./diagnostics.js";
export type { UrlReferenceHint } from "./serializer.js";
export { locateUrlAddresses } from "./url-addresses.js";
export { serializeDSL } from "./serializer.js";
export { newModelText } from "./new-model.js";
export { patchDSL } from "./patch.js";
export { readBackIds } from "./read-back-ids.js";
export type { PatchOptions } from "./patch.js";
export { withoutRawStatements } from "./raw-passthrough.js";
export { mapToJSON, mapFromJSON, loadMap } from "./json.js";

// Lexer helpers (for advanced consumers / tests)
export { parseCoords, parseDecorators, parseLabelOffset, slug, keywordOf } from "./lexer.js";
export type { ParsedCoords, InlineDecorators, LabelOffsetToken } from "./lexer.js";

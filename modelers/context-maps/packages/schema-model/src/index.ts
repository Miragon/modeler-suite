/**
 * @miragon/context-maps-schema-model — pure, DOM-free domain model for the Context Maps
 * notation: types, the notation specification, runtime validation and
 * deterministic serialisation. This package never imports React or the DOM.
 */

export {
  DND_MIME,
  DOCUMENT_VERSION,
  DOWNSTREAM_ROLES,
  RELATIONSHIP_PATTERNS,
  SUBDOMAIN_TYPES,
  SYMMETRIC_PATTERNS,
  UPSTREAM_ROLES,
  isSymmetricPattern,
  type BoundedContext,
  type CmDocument,
  type DownstreamRole,
  type Position,
  type Relationship,
  type RelationshipPattern,
  type Size,
  type SubdomainType,
  type UpstreamRole,
} from "./types.js";
export {
  ALL_PATTERN_SPECS,
  ALL_SUBDOMAIN_SPECS,
  DOWNSTREAM_MARK_COLOR,
  DOWNSTREAM_ROLE_SPECS,
  MARK_COLORS,
  MARK_LEGEND,
  RELATIONSHIP_PATTERN_SPECS,
  SUBDOMAIN_TYPE_SPECS,
  UPSTREAM_MARK_COLOR,
  UPSTREAM_ROLE_SPECS,
  dashArray,
  type RelationshipPatternSpec,
  type RoleSpec,
  type StrokeStyle,
  type SubdomainTypeSpec,
} from "./notation-spec.js";
export {
  DIAGRAM_ROOT_ID,
  MAX_COORDINATE,
  MAX_NESTING_DEPTH,
  PARSE_ISSUE_CODES,
  boundedContextSchema,
  documentSchema,
  parseDocument,
  parseDocumentText,
  relationshipSchema,
  reservedIdProblem,
  type ParseIssue,
  type ParseIssueCode,
  type ParseResult,
} from "./schema.js";
export { ContextMap, type SemanticFinding, type ValidationReport } from "./context-map.js";
export { serializeDocument, serializeDocumentText } from "./serialize.js";
export { createBoundedContext, createRelationship, emptyDocument, newId } from "./factory.js";
export {
  CONTEXT_KEYS,
  DOCUMENT_KEYS,
  RELATIONSHIP_KEYS,
  foreignFields,
  withForeignFields,
} from "./foreign.js";
export {
  EMBED_KEYWORD,
  decodeDoc,
  encodeDoc,
  pngExtractText,
  pngInsertText,
} from "./embedded-png.js";

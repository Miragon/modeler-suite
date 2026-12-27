/** @miragon/team-topologies-schema-model: the DOM-free model, notation, validation and serialisation. */

// The diagram and what it can do: read its teams and interactions, change into a new diagram
export { Topology } from "./topology.js";

export { DND_MIME, DOCUMENT_VERSION, INTERACTION_MODES, TEAM_TYPES } from "./types.js";
export type {
  FlowShape,
  InteractionMode,
  InteractionShape,
  Position,
  Size,
  TeamNode,
  TeamType,
  TextAnnotation,
  TtDocument,
} from "./types.js";

// The notation: shapes, official colours, sizes
export {
  ALL_INTERACTION_SPECS,
  ALL_TEAM_SPECS,
  ANNOTATION_SPEC,
  FLOW_SPEC,
  INTERACTION_MODE_SPECS,
  TEAM_TYPE_SPECS,
  dashArray,
} from "./notation.js";
export type {
  AnnotationSpec,
  FlowSpec,
  InteractionGlyph,
  InteractionModeSpec,
  StrokeStyle,
  TeamShape,
  TeamTypeSpec,
} from "./notation.js";

// Validation, migration and serialization
export {
  MAX_NESTING_DEPTH,
  annotationSchema,
  documentSchema,
  flowSchema,
  interactionSchema,
  teamNodeSchema,
} from "./schema.js";
export { canonicalize } from "./serialize.js";
export {
  ANNOTATION_FIELDS,
  DOCUMENT_FIELDS,
  FLOW_FIELDS,
  INTERACTION_FIELDS,
  TEAM_NODE_FIELDS,
  foreignFields,
  withForeignFields,
} from "./foreign.js";
export type { ForeignFields } from "./foreign.js";
export { DIAGRAM_ROOT_ID, associationId } from "./ids.js";
export type { DocumentIdProblem } from "./ids.js";

// A diagram embedded in a PNG picture (`.tt.png`): the document in a tEXt chunk
export {
  EMBED_KEYWORD,
  decodeDoc,
  encodeDoc,
  pngExtractText,
  pngInsertText,
} from "./png-embedding.js";

// New elements and diagrams
export {
  createFlowShape,
  createInteractionShape,
  createTeamNode,
  createTextAnnotation,
  newId,
} from "./factory.js";

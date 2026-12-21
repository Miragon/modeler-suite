import type { MapEdge, Method, Movement } from "@miragon/wardley-schema-model";
import type { Finding, ParseDiagnosticCode } from "./diagnostics.js";
import type { InlineDecorators, LabelOffsetToken } from "./lexer.js";

/* The statements the parser has read but not yet resolved into the map. */

export interface PendingLink {
  readonly left: string;
  readonly right: string;
  readonly kind: "dependency" | "flow";
  readonly bidirectional?: boolean;
  /** `+<` — flow direction reversed (right -> left). */
  readonly reverse?: boolean;
  readonly flowValue?: string;
  /** Annotation text after `;`. */
  readonly label?: string;
  /** Names as the serializer writes the statement, for a line that could also be its keyword's. */
  readonly writtenNames?: { readonly left: string; readonly right: string };
  readonly raw: string;
  readonly lineNo: number;
  readonly text: string;
}
export interface PendingEvolve {
  readonly name: string;
  readonly newLabel?: string;
  readonly target: number;
  readonly method?: Movement["method"];
  readonly labelOffset?: LabelOffsetToken;
  /** Findings that only matter once the evolve is applied; the whole line is kept otherwise. */
  readonly notes: readonly Finding[];
  readonly raw: string;
  readonly lineNo: number;
  readonly text: string;
}
export interface PipelineChild {
  readonly name: string;
  readonly maturity: number;
  readonly decorators: InlineDecorators;
  readonly labelOffset?: LabelOffsetToken;
  readonly color?: string;
  readonly lineNo: number;
  readonly text: string;
}
export interface PendingPipeline {
  readonly name: string;
  readonly lineNo: number;
  readonly text: string;
  /** Explicit range; if absent (OWM v2 block form without coordinates), it is derived from the children. */
  readonly start?: number;
  readonly end?: number;
  /** Explicit height — project extension `(y 0.x)`; otherwise derived from the anchor component. */
  readonly visibility?: number;
  readonly color?: string;
  /** Findings that only matter once the pipeline is drawn; the whole line is kept otherwise. */
  readonly notes: readonly Finding[];
  readonly raw: string;
  readonly children: PipelineChild[];
}
/** Legacy standalone line `build|buy|outsource <Name>` — method on an existing component. */
export interface PendingMethod {
  readonly name: string;
  readonly method: Method;
  readonly raw: string;
  readonly lineNo: number;
  readonly text: string;
}
export interface UrlDefinition {
  readonly name: string;
  readonly address: string;
  readonly lineNo: number;
  readonly text: string;
}
/** An `evolution`/`y-axis` line that cannot be used; `index` is its place in the passthrough. */
export interface UnusedConfigLine {
  readonly keyword: "evolution" | "y-axis";
  readonly code: ParseDiagnosticCode;
  readonly reason: string;
  readonly index: number;
  readonly line: number;
  readonly text: string;
}
/** A `url(Name)` reference on the element at `index`, not yet resolved. */
export interface PendingUrlRef {
  readonly index: number;
  readonly ref: string;
  readonly line: number;
  readonly text: string;
}
export interface PassthroughEntry {
  readonly text: string;
  readonly isComment: boolean;
  readonly lineNo: number;
  readonly source: string;
}
export type ReportAt = (
  code: ParseDiagnosticCode,
  message: string,
  line: number,
  text: string,
) => void;

/** How the links of a map become its edges. */
export interface EdgeReading {
  readonly idOfName: (name: string) => string | undefined;
  /** A link whose `name` names no element. */
  readonly unresolved: (link: PendingLink, name: string) => void;
  readonly labelOf: (link: PendingLink) => string | undefined;
  readonly built: (edge: MapEdge, link: PendingLink) => void;
}

export interface ParsedNode {
  readonly name: string;
  readonly coords: { a: number; b: number };
  readonly decorators: InlineDecorators;
  readonly labelOffset?: LabelOffsetToken;
  /** `url(Name)` reference (definition name, not yet resolved). */
  readonly urlRef?: string;
  /** Project extension `(color …)` — supported on every element line. */
  readonly color?: string;
}

/** Where a pipeline lies: its id, its height and its range of evolution. */
export interface PipelinePlacement {
  readonly id: string;
  readonly visibility: number;
  readonly range: PipelineRange;
}

export interface PipelineRange {
  readonly start: number;
  readonly end: number;
  readonly fromChildren?: boolean;
}

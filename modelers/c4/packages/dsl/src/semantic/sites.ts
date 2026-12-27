import type { DiagnosticCode, MetadataSymbols, Relationship } from "@miragon/c4-schema-model";
import type { Statement } from "../types.js";
import type { Context } from "./context.js";
import type { ElementRecord, RelationshipRecord, Target, ViewRecord } from "./records.js";

/** What the builder read a statement as: the edit layer finds its places by it. */
export type StatementRole =
  | "workspace"
  | "workspaceName"
  | "workspaceDescription"
  | "model"
  | "views"
  | "styles"
  | "element"
  | "elementReopen"
  | "relationship"
  | "relationshipReopen"
  | "group"
  | "groupProperty"
  | "description"
  | "technology"
  | "tags"
  | "url"
  | "metadata"
  | "properties"
  | "property"
  | "perspectives"
  | "archetypes"
  | "archetype"
  | "deploymentEnvironment"
  | "deploymentNode"
  | "deploymentGroup"
  | "instance"
  | "noRelationship"
  | "bulk"
  | "view"
  | "include"
  | "exclude"
  | "autoLayout"
  | "title"
  | "default"
  | "animation"
  | "animationStep"
  | "dynamicStep"
  | "parallel"
  | "imageContent"
  | "elementStyle"
  | "relationshipStyle"
  | "styleProperty"
  | "colourScheme"
  | "theme"
  | "terminology"
  | "configuration"
  | "constant"
  | "identifiers"
  | "impliedRelationships"
  | "includeFile"
  | "script"
  | "plugin"
  | "components"
  | "docs"
  | "opaque"
  | "unknown";

/** A statement's tokens after `${NAME}` substitution, keyword first (SPEC 3.1). */
export interface Values {
  readonly statement: Statement;
  readonly tokens: readonly string[];
  readonly assignee: string | undefined;
  /** `tokens[0]`, or "" for a statement that is only `{`. */
  readonly keyword: string;
  readonly lower: string;
  /** Per token: its raw text holds `${…}`, so a field it sets is read-only (SPEC 3.5). */
  readonly substituted: readonly boolean[];
}

/** The workspace statement and the statements that name and describe it, as the build read them. */
export interface WorkspaceInfo {
  readonly statement: Statement | undefined;
  readonly extendsSource: string | undefined;
  readonly name: string;
  readonly description: string;
  readonly nameToken: number | undefined;
  readonly descriptionToken: number | undefined;
  readonly nameStatements: readonly Statement[];
  readonly descriptionStatements: readonly Statement[];
}

/** The words a workspace's `terminology` block gives, by the term in lower case. */
export type TerminologyWords = Readonly<Partial<Record<string, string>>> & {
  readonly metadataSymbols?: MetadataSymbols;
};

/** A view term's operand nothing above the term defines; `checks.ts` tells a forward reference. */
export interface PendingTerm {
  readonly values: Values;
  readonly context: Context;
  readonly token: number;
  readonly written: string;
}

/** A `-/>` statement: Structurizr removes replicated relationships between the ends' instances. */
export interface NoRelationshipSite {
  readonly values: Values;
  readonly context: Context;
  readonly source: Target | undefined;
  readonly destination: Target | undefined;
  readonly description: string | undefined;
}

export interface DynamicStepSite {
  readonly view: ViewRecord;
  readonly statement: Statement;
  readonly elements: readonly ElementRecord[];
  readonly relationship: RelationshipRecord | undefined;
  /** The `<source> -> <destination>` form's description and technology, as written. */
  readonly description?: string | undefined;
  readonly technology?: string | undefined;
  /** The relationship the `<source> -> <destination>` form shows, once the model is finished. */
  resolved?: Relationship | undefined;
}

/** What a diagnostic of a statement reports and which of its tokens it points at. */
export interface DiagnosticSite {
  readonly code?: DiagnosticCode;
  readonly token?: number | undefined;
}

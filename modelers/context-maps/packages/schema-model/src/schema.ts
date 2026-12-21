import { z } from "zod";
import {
  DOCUMENT_VERSION,
  DOWNSTREAM_ROLES,
  RELATIONSHIP_PATTERNS,
  SUBDOMAIN_TYPES,
  UPSTREAM_ROLES,
} from "./types.js";
import type { CmDocument } from "./types.js";
import { CONTEXT_KEYS, DOCUMENT_KEYS, RELATIONSHIP_KEYS, foreignFields } from "./foreign.js";

/**
 * The largest coordinate or size a document may hold, in canvas px. A map a million pixels across
 * is far beyond any real diagram; values near the float limit (1e38) would turn the canvas's
 * zoom-to-fit into a zero scale and its viewbox into NaN, so such a file is rejected instead.
 */
export const MAX_COORDINATE = 1_000_000;

/**
 * Objects and arrays nested deeper than this make a document invalid; the document itself is the
 * first level. The serializer, structured cloning and JSON tooling descend one call per level and
 * overflow the stack a few thousand levels down, so the canvas would open such a file and fail to
 * save it. The model's own fields need four levels; only the values of foreign keys go deeper.
 */
export const MAX_NESTING_DEPTH = 100;

/** The id of the canvas's own root element, which holds the map's title. */
export const DIAGRAM_ROOT_ID = "cm-root";

/**
 * Why `id` cannot name a context or relationship, or `undefined` when it can. The canvas keeps one
 * element per id in a plain object: the ids of its own roots (the map's root and the implicit roots
 * diagram-js creates) are taken, and the name of a built-in object property (`constructor`,
 * `toString`, `__proto__`, …) already resolves there. Either makes the import fail, so the file is
 * rejected with the id as the reason.
 */
export function reservedIdProblem(id: string): string | undefined {
  if (id === DIAGRAM_ROOT_ID || id.startsWith("__implicitroot")) {
    return `the id "${id}" is reserved for the diagram itself`;
  }
  if (Object.hasOwn(Object.prototype, id)) {
    return `the id "${id}" is reserved: it names a built-in property of JavaScript objects`;
  }
  return undefined;
}

const elementIdSchema = z
  .string()
  .min(1)
  .refine((id) => !DocumentParser.isReservedId(id), {
    error: (issue) => reservedIdProblem(String(issue.input)),
  });

const subdomainTypeSchema = z.enum(SUBDOMAIN_TYPES as unknown as [string, ...string[]]);
const patternSchema = z.enum(RELATIONSHIP_PATTERNS as unknown as [string, ...string[]]);
const upstreamRoleSchema = z.enum(UPSTREAM_ROLES as unknown as [string, ...string[]]);
const downstreamRoleSchema = z.enum(DOWNSTREAM_ROLES as unknown as [string, ...string[]]);

const sizeSchema = z.object({
  width: z.number().finite().positive().max(MAX_COORDINATE),
  height: z.number().finite().positive().max(MAX_COORDINATE),
});

const coordinateSchema = z.number().finite().min(-MAX_COORDINATE).max(MAX_COORDINATE);

const positionSchema = z.object({
  x: coordinateSchema,
  y: coordinateSchema,
});

const hexColor = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "expected a hex colour");

export const boundedContextSchema = z.object({
  id: elementIdSchema,
  label: z.string(),
  subdomainType: subdomainTypeSchema.optional(),
  team: z.string().optional(),
  description: z.string().optional(),
  position: positionSchema,
  size: sizeSchema,
  fill: hexColor.optional(),
  stroke: hexColor.optional(),
});

export const relationshipSchema = z.object({
  id: elementIdSchema,
  from: z.string().min(1),
  to: z.string().min(1),
  pattern: patternSchema,
  upstreamRoles: z.array(upstreamRoleSchema).optional(),
  downstreamRoles: z.array(downstreamRoleSchema).optional(),
  label: z.string().optional(),
  description: z.string().optional(),
  implementationTechnology: z.string().optional(),
});

export const documentSchema = z.object({
  version: z.literal(DOCUMENT_VERSION),
  title: z.string(),
  contexts: z.array(boundedContextSchema),
  relationships: z.array(relationshipSchema),
});

/**
 * The kinds of reasons a text is no context map, as hosts switch on them (`<subject>-<problem>`,
 * CONTRIBUTING.md#finding-codes). A code stays; its message may be reworded.
 */
export const PARSE_ISSUE_CODES = [
  "json-unreadable",
  "document-unreadable",
  "version-unknown",
  "value-missing",
  "value-unreadable",
  "value-outside-limits",
  "id-reserved",
  "id-duplicate",
  "nesting-outside-limits",
] as const;

export type ParseIssueCode = (typeof PARSE_ISSUE_CODES)[number];

/** One reason a document is invalid, at the path of the offending value (`[]` = the whole text). */
export interface ParseIssue {
  readonly code: ParseIssueCode;
  readonly path: ReadonlyArray<string | number>;
  readonly message: string;
}

export type ParseResult =
  | { readonly ok: true; readonly document: CmDocument }
  | {
      readonly ok: false;
      readonly error: string;
      /** Where the document is invalid; `parseDocument` and `parseDocumentText` always set it. */
      readonly issues?: readonly ParseIssue[];
    };

/**
 * Validates and (if necessary) migrates unknown data into a {@link CmDocument}.
 * Returns a discriminated result rather than throwing so callers can show a
 * friendly message. Keys this version does not know stay on the document, its
 * contexts and its relationships (see `foreign.ts`), so a save writes them back.
 */
export function parseDocument(input: unknown): ParseResult {
  return new DocumentParser(input).parse();
}

/**
 * Parses the text of a `.cm`/`.cm.json` file. An empty text is an empty document (a file the
 * editor just created); anything that is not JSON fails with the parser's message.
 */
export function parseDocumentText(text: string): ParseResult {
  return DocumentParser.parseText(text);
}

/** One wide container beyond the depth limit would otherwise give an error text too long for a string. */
const MAX_NESTING_ISSUES = 100;

/** An object or array the nesting walk is inside of. */
class OpenContainer {
  readonly #keys: readonly string[] | undefined;
  readonly #size: number;
  #next = 0;

  constructor(
    readonly container: object,
    readonly keyInParent: string | number | undefined,
  ) {
    this.#keys = Array.isArray(container) ? undefined : Object.keys(container);
    this.#size = this.#keys?.length ?? (container as unknown[]).length;
  }

  nextKey(): string | number | undefined {
    if (this.#next === this.#size) return undefined;
    const index = this.#next++;
    return this.#keys === undefined ? index : this.#keys[index]!;
  }
}

/** Reads unknown data, or a file's text, into a document, each issue in document order. */
class DocumentParser {
  readonly #input: unknown;

  constructor(input: unknown) {
    this.#input = input;
  }

  static isReservedId(id: string): boolean {
    return reservedIdProblem(id) !== undefined;
  }

  static #valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
    return path.reduce<unknown>(
      (value, key) =>
        value !== null && typeof value === "object"
          ? (value as Record<PropertyKey, unknown>)[key]
          : undefined,
      input,
    );
  }

  static #shapeIssueCode(issue: z.core.$ZodIssue, input: unknown): ParseIssueCode {
    if (issue.path.length === 0) return "document-unreadable";
    if (issue.code === "custom") return "id-reserved";
    if (issue.code === "too_big" || issue.code === "too_small") return "value-outside-limits";
    if (issue.code === "invalid_type" && DocumentParser.#valueAt(input, issue.path) === undefined) {
      return "value-missing";
    }
    return "value-unreadable";
  }

  static #failure(issues: ParseIssue[]): ParseResult {
    return {
      ok: false,
      error: issues
        .map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`)
        .join("; "),
      issues,
    };
  }

  parse(): ParseResult {
    const input = this.#input;
    if (Array.isArray(input))
      return DocumentParser.#failure([
        { code: "document-unreadable", path: [], message: "expected an object, got a list" },
      ]);
    const newer = DocumentParser.#newerVersionOf(input);
    if (newer !== undefined) {
      return DocumentParser.#failure([
        {
          code: "version-unknown",
          path: ["version"],
          message: `${newer} is newer than this modeler reads (${DOCUMENT_VERSION}); update the modeler to open this file`,
        },
      ]);
    }
    const migrated = DocumentParser.#migrate(input);
    const result = documentSchema.safeParse(migrated);
    const shapeIssues: ParseIssue[] = result.success
      ? []
      : result.error.issues.map((issue) => ({
          code: DocumentParser.#shapeIssueCode(issue, migrated),
          path: issue.path.filter(
            (segment): segment is string | number => typeof segment !== "symbol",
          ),
          message: issue.message,
        }));
    // Next to the shape, so a fix of the shape does not bring up the repeat one round later.
    const sections = DocumentParser.#sectionsInFileOrder(migrated);
    const issues = DocumentParser.#inDocumentOrder(
      [
        ...shapeIssues,
        ...DocumentParser.#repeatedIdIssues(migrated, sections),
        ...DocumentParser.#nestingIssues(migrated),
      ],
      sections,
    );
    if (!result.success || issues.length > 0) return DocumentParser.#failure(issues);
    return {
      ok: true,
      document: DocumentParser.#keepForeignFields(
        result.data as CmDocument,
        migrated as Record<string, unknown>,
      ),
    };
  }

  static parseText(text: string): ParseResult {
    const json = text.replace(/^\uFEFF/, "");
    if (json.trim() === "") return parseDocument({});
    let value: unknown;
    try {
      value = JSON.parse(json);
    } catch (error) {
      return DocumentParser.#failure([
        {
          code: "json-unreadable",
          path: [],
          message: `not valid JSON: ${error instanceof Error ? error.message : String(error)}`,
        },
      ]);
    }
    return parseDocument(value);
  }

  /** A hand-written file may list relationships first: the order follows the file. */
  static #sectionsInFileOrder(input: unknown): readonly string[] {
    return input !== null && typeof input === "object" ? Object.keys(input) : [];
  }

  /**
   * The canvas keeps one element per id, so a repeated id cannot be drawn. Read from the raw input,
   * so a repeat shows while other values are still invalid.
   */
  static #repeatedIdIssues(input: unknown, sections: readonly string[]): ParseIssue[] {
    if (input == null || typeof input !== "object") return [];
    const seen = new Set<string>();
    const issues: ParseIssue[] = [];
    const lists = sections.filter((key) => key === "contexts" || key === "relationships");
    for (const list of lists) {
      const entries = (input as Record<string, unknown>)[list];
      if (!Array.isArray(entries)) continue;
      entries.forEach((entry: unknown, index) => {
        const id = DocumentParser.#idOf(entry);
        if (id === undefined || DocumentParser.isReservedId(id)) return;
        if (seen.has(id)) {
          issues.push({
            code: "id-duplicate",
            path: [list, index, "id"],
            message: `duplicate id "${id}"; ids must be unique across contexts and relationships`,
          });
        }
        seen.add(id);
      });
    }
    return issues;
  }

  /**
   * An explicit stack, as the files this guards against overflow a recursive walk. It holds only the
   * containers the walk is inside of, so a wide container costs no more memory than a narrow one.
   */
  static #nestingIssues(input: unknown): ParseIssue[] {
    const issues: ParseIssue[] = [];
    if (!DocumentParser.#isContainer(input)) return issues;
    // One container may sit in several places or inside itself: a second walk would grow exponentially.
    const deepestWalk = new WeakMap<object, number>();
    const open: OpenContainer[] = [];
    const enter = (container: object, keyInParent?: string | number): void => {
      deepestWalk.set(container, open.length);
      open.push(new OpenContainer(container, keyInParent));
    };
    enter(input);
    while (open.length > 0 && issues.length < MAX_NESTING_ISSUES) {
      const current = open[open.length - 1]!;
      const key = current.nextKey();
      if (key === undefined) {
        open.pop();
        continue;
      }
      const entry: unknown = (current.container as Record<string | number, unknown>)[key];
      if (!DocumentParser.#isContainer(entry)) continue;
      if (open.length >= MAX_NESTING_DEPTH) {
        issues.push({
          code: "nesting-outside-limits",
          path: [...open.flatMap(({ keyInParent }) => keyInParent ?? []), key],
          message: `objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep`,
        });
        continue;
      }
      if ((deepestWalk.get(entry) ?? -1) >= open.length) continue;
      enter(entry, key);
    }
    return issues;
  }

  static #isContainer(value: unknown): value is object {
    return typeof value === "object" && value !== null;
  }

  static #idOf(entry: unknown): string | undefined {
    if (entry === null || typeof entry !== "object") return undefined;
    const { id } = entry as { id?: unknown };
    return typeof id === "string" && id !== "" ? id : undefined;
  }

  static #inDocumentOrder(issues: ParseIssue[], sections: readonly string[]): ParseIssue[] {
    const section = ({ path }: ParseIssue): number => {
      const index = typeof path[0] === "string" ? sections.indexOf(path[0]) : -1;
      return index === -1 ? sections.length : index;
    };
    const element = ({ path }: ParseIssue): number => (typeof path[1] === "number" ? path[1] : -1);
    return issues.sort((a, b) => section(a) - section(b) || element(a) - element(b));
  }

  /** Read as version 1, a newer document would be saved as version 1, losing what it means. */
  static #newerVersionOf(input: unknown): number | undefined {
    if (input == null || typeof input !== "object") return undefined;
    const version = (input as { version?: unknown }).version;
    return typeof version === "number" && version > DOCUMENT_VERSION ? version : undefined;
  }

  /** v1 is the first version, so this only fills in a loosely written file's containers. */
  static #migrate(input: unknown): unknown {
    if (input == null || typeof input !== "object") return input;
    const doc = input as Record<string, unknown>;
    const next: Record<string, unknown> = { ...doc };
    next.version = DOCUMENT_VERSION;
    if (typeof next.title !== "string") next.title = "Untitled context map";
    if (!Array.isArray(next.contexts)) next.contexts = [];
    if (!Array.isArray(next.relationships)) next.relationships = [];
    return next;
  }

  static #appendForeignFields<T extends object>(
    known: T,
    source: unknown,
    knownKeys: readonly string[],
  ): T {
    if (source === null || typeof source !== "object") return known;
    const foreign = Object.entries(foreignFields(source, knownKeys));
    return foreign.length === 0
      ? known
      : (Object.fromEntries([...Object.entries(known), ...foreign]) as T);
  }

  static #keepForeignFields(parsed: CmDocument, source: Record<string, unknown>): CmDocument {
    const contexts = source.contexts as unknown[];
    const relationships = source.relationships as unknown[];
    return DocumentParser.#appendForeignFields(
      {
        ...parsed,
        contexts: parsed.contexts.map((context, index) =>
          DocumentParser.#appendForeignFields(context, contexts[index], CONTEXT_KEYS),
        ),
        relationships: parsed.relationships.map((relationship, index) =>
          DocumentParser.#appendForeignFields(
            relationship,
            relationships[index],
            RELATIONSHIP_KEYS,
          ),
        ),
      },
      source,
      DOCUMENT_KEYS,
    );
  }
}

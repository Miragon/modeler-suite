import type { z } from "zod";
import {
  chainConnectionSchema,
  documentMetaSchema,
  orgUnitElementSchema,
  stepElementSchema,
  valueChainDocumentSchema,
} from "./schema.js";
import { migrate, CURRENT_SCHEMA_VERSION } from "./migrations.js";
import type {
  Bounds,
  ChainConnection,
  ConnectionType,
  DiagramElement,
  ElementType,
  Point,
  ValueChainDocument,
} from "./types.js";

const COORD_PRECISION = 3;

/** The editor's ids for the diagram itself, which an element would collide with. */
export const RESERVED_IDS: readonly string[] = ["vc-root"];

/** The prefix of diagram-js's own roots, which an element would collide with after a clear. */
const ENGINE_ROOT_ID_PREFIX = "__implicitroot";

/** JSON.parse keeps a `__proto__` key that validation would drop silently, so it is rejected. */
const FORBIDDEN_KEY = "__proto__";

/** Deeper nesting is invalid: the serializer and jsonc-parser overflow the stack further down. */
export const MAX_NESTING_DEPTH = 100;

/** The entries of shared containers the serializer may write again: copies grow exponentially. */
const MAX_REPEATED_ENTRIES = 1_000_000;

/**
 * What a finding is about, `<subject>-<problem>` in the suite's vocabulary of finding codes. Hosts
 * switch on it; the message may be reworded.
 */
export const DOCUMENT_ISSUE_CODES = [
  "key-reserved",
  "nesting-outside-limits",
  "schema-version-unknown",
  "field-missing",
  "field-unknown",
  "value-empty",
  "value-outside-limits",
  "value-unknown",
  "value-unreadable",
  "id-reserved",
  "id-duplicate",
  "connection-end-not-found",
  "connection-loop-not-allowed",
  "connection-type-not-allowed",
] as const;

export type DocumentIssueCode = (typeof DOCUMENT_ISSUE_CODES)[number];

/** A finding that makes a document invalid. */
export interface DocumentIssue {
  readonly code: DocumentIssueCode;
  readonly message: string;
  /** Where the finding sits: object keys and array indices, starting at the document root. */
  readonly path: readonly (string | number)[];
}

/**
 * Validates a raw object as a value chain document, with the invariants Zod cannot express (unique
 * and reserved ids, resolvable endpoints, the relation matrix). Unknown keys stay.
 */
export function validateDocument(data: unknown): ValueChainDocument {
  return new DocumentChecks(data).validated();
}

/**
 * Every finding that keeps `data` from loading, with its location; empty for a valid document. Of
 * the `__proto__` keys and too deep containers, the first 100 in document order; a container a
 * JavaScript caller shares is checked again only where it lies deeper, so the verdict holds but
 * findings at its other places may be missing.
 */
export function documentIssues(data: unknown): DocumentIssue[] {
  return new DocumentChecks(data).issues();
}

/** Each nesting finding holds a path of {@link MAX_NESTING_DEPTH} keys: millions would not fit. */
const MAX_STRUCTURE_ISSUES = 100;

/** A container the walk is inside of, and how far it has read its entries. */
class OpenContainer {
  readonly #container: object;
  readonly #keys: readonly string[] | undefined;
  readonly #size: number;
  #next = 0;

  constructor(
    container: object,
    readonly keyInParent: string | number | undefined,
  ) {
    this.#container = container;
    this.#keys = Array.isArray(container) ? undefined : Object.keys(container);
    this.#size = this.#keys?.length ?? (container as unknown[]).length;
  }

  /** The key of the next entry and its value, or `undefined` once every entry is read. */
  nextEntry(): { readonly key: string | number; readonly value: unknown } | undefined {
    if (this.#next === this.#size) return undefined;
    const index = this.#next++;
    const key = this.#keys === undefined ? index : this.#keys[index]!;
    return { key, value: (this.#container as Record<string | number, unknown>)[key] };
  }
}

/** sequence/hierarchy link steps; assignment links an org unit with a step. */
export function connectionAllowed(
  type: ConnectionType,
  sourceType: ElementType,
  targetType: ElementType,
): boolean {
  if (type === "assignment") {
    return (
      (sourceType === "orgUnit" && targetType === "step") ||
      (sourceType === "step" && targetType === "orgUnit")
    );
  }
  return sourceType === "step" && targetType === "step";
}

/** Migrates (if needed) and validates. Use this for any external input. */
export function loadDocument(data: unknown): ValueChainDocument {
  return validateDocument(migrate(data));
}

export function parseDocumentJSON(json: string): ValueChainDocument {
  return loadDocument(JSON.parse(json) as unknown);
}

export function createEmptyDocument(name = "Untitled value chain"): ValueChainDocument {
  return { schemaVersion: CURRENT_SCHEMA_VERSION, meta: { name }, elements: [], connections: [] };
}

type Fields = Record<string, unknown>;

/** The fields of a document part that its schema does not define. */
class ExtensionFields {
  readonly #knownKeys: ReadonlySet<string>;

  constructor(shape: object) {
    this.#knownKeys = new Set(Object.keys(shape));
  }

  of(value: object): Fields {
    return Object.fromEntries(Object.entries(value).filter(([key]) => !this.#knownKeys.has(key)));
  }
}

const DOCUMENT_FIELDS = new ExtensionFields(valueChainDocumentSchema.shape);
const META_FIELDS = new ExtensionFields(documentMetaSchema.shape);
const STEP_FIELDS = new ExtensionFields(stepElementSchema.shape);
const ORG_UNIT_FIELDS = new ExtensionFields(orgUnitElementSchema.shape);
const CONNECTION_FIELDS = new ExtensionFields(chainConnectionSchema.shape);

/** The document's own fields the schema does not define (vendor extensions), as a new object. */
export function documentExtensions(document: object): Fields {
  return DOCUMENT_FIELDS.of(document);
}

/** The meta fields the schema does not define, as a new object. */
export function metaExtensions(meta: object): Fields {
  return META_FIELDS.of(meta);
}

/** The element fields its type does not define (an org unit's `link` included), as a new object. */
export function elementExtensions(element: DiagramElement): Fields {
  return (element.elementType === "step" ? STEP_FIELDS : ORG_UNIT_FIELDS).of(element);
}

/** The connection fields the schema does not define, as a new object. */
export function connectionExtensions(connection: ChainConnection): Fields {
  return CONNECTION_FIELDS.of(connection);
}

/**
 * Deterministic serialization for clean diffs: elements and connections sorted by id, coordinates
 * rounded to 3 decimals, keys deep-sorted; unknown keys' values as they are. Throws on a value that
 * contains itself and past 1,000,000 repeated entries of shared containers.
 */
export function serializeDocument(document: ValueChainDocument): string {
  return new CanonicalJson(document).text();
}

/** The checks that tell whether a value is a value chain document, and where it is not. */
class DocumentChecks {
  readonly #data: unknown;

  /** `data` is the raw value to check, as read from JSON or handed over by a caller. */
  constructor(data: unknown) {
    this.#data = data;
  }

  /** The document `data` is, or an error with its first finding. */
  validated(): ValueChainDocument {
    const [structural] = this.#structureIssues();
    if (structural) {
      throw new Error(structural.message);
    }
    const parsed = valueChainDocumentSchema.parse(this.#data) as ValueChainDocument;
    const [invariant] = DocumentChecks.#invariantIssues(parsed);
    if (invariant) {
      throw new Error(invariant.message);
    }
    return parsed;
  }

  /** Every finding that keeps `data` from loading; empty for a valid document. */
  issues(): DocumentIssue[] {
    const structural = this.#structureIssues();
    if (structural.length > 0) {
      return structural;
    }
    let migrated: unknown;
    try {
      migrated = migrate(this.#data);
    } catch (error) {
      return [
        {
          code: "schema-version-unknown",
          message: DocumentChecks.#messageOf(error),
          path: ["schemaVersion"],
        },
      ];
    }
    const parsed = valueChainDocumentSchema.safeParse(migrated);
    if (!parsed.success) {
      return parsed.error.issues.map((issue) => {
        const path = issue.path.filter((key): key is string | number => typeof key !== "symbol");
        return {
          code: DocumentChecks.#schemaIssueCode(issue, DocumentChecks.#valueAt(migrated, path)),
          message: issue.message,
          path,
        };
      });
    }
    return DocumentChecks.#invariantIssues(parsed.data as ValueChainDocument);
  }

  /** The suite's finding code of what the schema refuses. */
  static #schemaIssueCode(issue: z.core.$ZodIssue, value: unknown): DocumentIssueCode {
    switch (issue.code) {
      case "invalid_type":
        return value === undefined ? "field-missing" : "value-unreadable";
      case "unrecognized_keys":
        return "field-unknown";
      case "too_small":
        return issue.origin === "string" ? "value-empty" : "value-outside-limits";
      case "too_big":
        return "value-outside-limits";
      case "invalid_union":
      case "invalid_value":
        return "value-unknown";
      default:
        return "value-unreadable";
    }
  }

  static #valueAt(data: unknown, path: readonly (string | number)[]): unknown {
    let value = data;
    for (const key of path) {
      if (!DocumentChecks.#isContainer(value) || !Object.hasOwn(value, key)) return undefined;
      value = (value as Record<string | number, unknown>)[key];
    }
    return value;
  }

  static #invariantIssues(document: ValueChainDocument): DocumentIssue[] {
    const issues: DocumentIssue[] = [];
    const ids = new Set<string>();
    const checkId = (id: string, path: (string | number)[]): void => {
      if (RESERVED_IDS.includes(id) || id.startsWith(ENGINE_ROOT_ID_PREFIX)) {
        issues.push({
          code: "id-reserved",
          message: `Id "${id}" is reserved for the diagram itself.`,
          path,
        });
      } else if (Object.hasOwn(Object.prototype, id)) {
        // The editor's element registry is a plain object, where these names already resolve.
        issues.push({
          code: "id-reserved",
          message: `Id "${id}" is reserved: it names a built-in property of JavaScript objects.`,
          path,
        });
      } else if (ids.has(id)) {
        issues.push({ code: "id-duplicate", message: `Duplicate id "${id}" in document.`, path });
      }
      ids.add(id);
    };
    document.elements.forEach((element, index) => checkId(element.id, ["elements", index, "id"]));
    document.connections.forEach((connection, index) =>
      checkId(connection.id, ["connections", index, "id"]),
    );

    const typeById = new Map<string, ElementType>(
      document.elements.map((element) => [element.id, element.elementType]),
    );
    document.connections.forEach((connection, index) => {
      const path = ["connections", index];
      const unresolved = (["source", "target"] as const).filter(
        (end) => !typeById.has(connection[end]),
      );
      for (const end of unresolved) {
        issues.push({
          code: "connection-end-not-found",
          message: `Connection "${connection.id}" references unknown element "${connection[end]}".`,
          path: [...path, end],
        });
      }
      if (unresolved.length > 0) {
        return;
      }
      if (connection.source === connection.target) {
        issues.push({
          code: "connection-loop-not-allowed",
          message: `Connection "${connection.id}" must not connect an element to itself.`,
          path: [...path, "target"],
        });
        return;
      }
      const sourceType = typeById.get(connection.source)!;
      const targetType = typeById.get(connection.target)!;
      if (!connectionAllowed(connection.connectionType, sourceType, targetType)) {
        issues.push({
          code: "connection-type-not-allowed",
          message:
            `Connection "${connection.id}" (${connection.connectionType}) must not connect ` +
            `${sourceType} to ${targetType}.`,
          path: [...path, "connectionType"],
        });
      }
    });
    return issues;
  }

  /**
   * `__proto__` keys and the containers beyond {@link MAX_NESTING_DEPTH}, in document order. An
   * explicit stack of the open containers only: the files it guards against overflow a recursion.
   */
  #structureIssues(): DocumentIssue[] {
    const data = this.#data;
    const issues: DocumentIssue[] = [];
    if (!DocumentChecks.#isContainer(data)) {
      return issues;
    }
    // A shared container walked again no deeper than before finds nothing new, at exponential cost.
    const deepestWalk = new WeakMap<object, number>();
    const open: OpenContainer[] = [];
    const enter = (container: object, keyInParent?: string | number): void => {
      deepestWalk.set(container, open.length);
      open.push(new OpenContainer(container, keyInParent));
    };
    const pathTo = (key: string | number): (string | number)[] => [
      ...open.flatMap(({ keyInParent }) => keyInParent ?? []),
      key,
    ];
    enter(data);
    while (open.length > 0 && issues.length < MAX_STRUCTURE_ISSUES) {
      const next = open[open.length - 1]!.nextEntry();
      if (next === undefined) {
        open.pop();
        continue;
      }
      const { key, value: entry } = next;
      if (key === FORBIDDEN_KEY) {
        issues.push({
          code: "key-reserved",
          message: `The key "${FORBIDDEN_KEY}" is not allowed.`,
          path: pathTo(key),
        });
        continue;
      }
      if (!DocumentChecks.#isContainer(entry)) {
        continue;
      }
      if (open.length >= MAX_NESTING_DEPTH) {
        issues.push({
          code: "nesting-outside-limits",
          message: `Objects and arrays may nest at most ${MAX_NESTING_DEPTH} levels deep.`,
          path: pathTo(key),
        });
        continue;
      }
      if ((deepestWalk.get(entry) ?? -1) >= open.length) {
        continue;
      }
      enter(entry, key);
    }
    return issues;
  }

  static #isContainer(value: unknown): value is object {
    return typeof value === "object" && value !== null;
  }

  static #messageOf(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
  }
}

/** The one text a document is written as: sorted, rounded, with its keys in order. */
class CanonicalJson {
  readonly #document: ValueChainDocument;

  constructor(document: ValueChainDocument) {
    this.#document = document;
  }

  text(): string {
    return CanonicalJson.#stableStringify(this.#canonical());
  }

  // Code-point comparison: localeCompare would make the output depend on the runtime's
  // locale/ICU data and break the determinism guarantee.
  static #compare(a: string, b: string): number {
    return a < b ? -1 : a > b ? 1 : 0;
  }

  #canonical(): ValueChainDocument {
    const document = this.#document;
    const byId = <T extends { readonly id: string }>(a: T, b: T): number =>
      CanonicalJson.#compare(a.id, b.id);
    return {
      ...document,
      elements: [...document.elements]
        .sort(byId)
        .map((element) => ({ ...element, bounds: CanonicalJson.#roundBounds(element.bounds) })),
      connections: [...document.connections].sort(byId).map((connection) => ({
        ...connection,
        waypoints: connection.waypoints.map(CanonicalJson.#roundPoint),
      })),
    };
  }

  static #round(value: number): number {
    const factor = 10 ** COORD_PRECISION;
    return Math.round(value * factor) / factor;
  }

  static #roundBounds(bounds: Bounds): Bounds {
    return {
      x: CanonicalJson.#round(bounds.x),
      y: CanonicalJson.#round(bounds.y),
      width: CanonicalJson.#round(bounds.width),
      height: CanonicalJson.#round(bounds.height),
    };
  }

  static #roundPoint(point: Point): Point {
    return { x: CanonicalJson.#round(point.x), y: CanonicalJson.#round(point.y) };
  }

  static #stableStringify(value: unknown): string {
    // Only the containers on the current path: one object in several places is no cycle.
    const ancestors = new Set<object>();
    const writtenContainers = new WeakSet<object>();
    let repeatedEntries = 0;
    const sortKeys = (input: unknown): unknown => {
      if (typeof input !== "object" || input === null) {
        return input;
      }
      if (ancestors.has(input)) {
        throw new Error("Cannot serialize a cyclic document.");
      }
      if (writtenContainers.has(input)) {
        repeatedEntries += Array.isArray(input) ? input.length : Object.keys(input).length;
        if (repeatedEntries > MAX_REPEATED_ENTRIES) {
          throw new Error(
            `Cannot serialize a document whose shared objects and arrays would repeat more than ${MAX_REPEATED_ENTRIES} entries.`,
          );
        }
      } else {
        writtenContainers.add(input);
      }
      ancestors.add(input);
      const sorted = Array.isArray(input)
        ? input.map(sortKeys)
        : Object.fromEntries(
            Object.entries(input)
              .sort(([a], [b]) => CanonicalJson.#compare(a, b))
              .map(([key, entry]) => [key, sortKeys(entry)]),
          );
      ancestors.delete(input);
      return sorted;
    };
    return `${JSON.stringify(sortKeys(value), null, 2)}\n`;
  }
}

/**
 * The document model's validation with Zod: whatever comes from outside goes through
 * {@link DocumentParser}. Fields the schema does not know pass through (`foreign.ts`), so another
 * tool's data survives a save.
 */

import { z } from "zod";
import { DocumentIdRules } from "./ids.js";
import { DOCUMENT_VERSION, INTERACTION_MODES, TEAM_TYPES } from "./types.js";
import type { TtDocument } from "./types.js";

const teamTypeSchema = z.enum(TEAM_TYPES as unknown as [string, ...string[]]);
const interactionModeSchema = z.enum(INTERACTION_MODES as unknown as [string, ...string[]]);

const sizeSchema = z.object({
  width: z.number().finite().positive(),
  height: z.number().finite().positive(),
});

const positionSchema = z.object({
  x: z.number().finite(),
  y: z.number().finite(),
});

const hexColor = z.string().regex(/^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, "expected a hex colour");

export const teamNodeSchema = z.looseObject({
  id: z.string().min(1),
  type: teamTypeSchema,
  label: z.string(),
  description: z.string().optional(),
  position: positionSchema,
  size: sizeSchema,
  fill: hexColor.optional(),
  stroke: hexColor.optional(),
});

export const interactionSchema = z.looseObject({
  id: z.string().min(1),
  mode: interactionModeSchema,
  label: z.string().optional(),
  position: positionSchema,
  size: sizeSchema,
  fill: hexColor.optional(),
  stroke: hexColor.optional(),
});

export const flowSchema = z.looseObject({
  id: z.string().min(1),
  label: z.string().optional(),
  position: positionSchema,
  size: sizeSchema,
});

export const annotationSchema = z.looseObject({
  id: z.string().min(1),
  text: z.string(),
  position: positionSchema,
  size: sizeSchema,
  attachedTo: z.string().min(1).optional(),
});

export const documentSchema = z
  .looseObject({
    version: z.literal(DOCUMENT_VERSION),
    title: z.string(),
    nodes: z.array(teamNodeSchema),
    interactions: z.array(interactionSchema),
    flows: z.array(flowSchema),
    annotations: z.array(annotationSchema),
  })
  .superRefine((document, context) => {
    for (const { code, path, message } of new DocumentIdRules(document).problems()) {
      context.addIssue({ code: "custom", path: [...path], message, params: { code } });
    }
  });

/**
 * What kind of problem an issue is, `<subject>-<problem>` as the suite's finding codes are named.
 * A host switches on it; the message is for people.
 */
export type DocumentIssueCode =
  | "document-unreadable"
  | "nesting-outside-limits"
  | "field-missing"
  | "team-type-unknown"
  | "interaction-mode-unknown"
  | "colour-unreadable"
  | "value-unreadable"
  | "id-duplicate"
  | "id-reserved";

/** One reason a document is invalid, at the path of the offending value. */
export interface DocumentIssue {
  readonly code: DocumentIssueCode;
  readonly path: readonly (string | number)[];
  readonly message: string;
}

export type ParseResult =
  | { readonly ok: true; readonly document: TtDocument }
  | { readonly ok: false; readonly error: string; readonly issues: readonly DocumentIssue[] };

/**
 * Deeper nesting makes a document invalid (the document is level one): the serializer, structured
 * cloning and jsonc-parser overflow the stack a few thousand levels down; a document needs four.
 */
export const MAX_NESTING_DEPTH = 100;

/** Each carries a path of {@link MAX_NESTING_DEPTH} keys: one wide container would give millions. */
const MAX_NESTING_ISSUES = 100;

/** A container the nesting walk is inside of, and how far it has read its entries. */
class OpenContainer {
  readonly #keys: readonly string[] | undefined;
  readonly #size: number;
  #next = 0;

  constructor(
    private readonly container: object,
    readonly keyInParent: string | number | undefined,
  ) {
    this.#keys = Array.isArray(container) ? undefined : Object.keys(container);
    this.#size = this.#keys?.length ?? (container as unknown[]).length;
  }

  isRead(): boolean {
    return this.#next === this.#size;
  }

  /** The next entry's key and value. */
  nextEntry(): { readonly key: string | number; readonly value: unknown } {
    const index = this.#next++;
    const key = this.#keys === undefined ? index : this.#keys[index]!;
    return { key, value: (this.container as Record<string | number, unknown>)[key] };
  }
}

/** The last document version that modelled interactions as edges without geometry. */
const EDGE_INTERACTIONS_VERSION = 1;

interface Migration {
  readonly document: unknown;
  /** For each interaction the migrated document keeps, its index in the input. */
  readonly interactionFileIndexes: readonly number[];
}

/**
 * Reads unknown data as a document: checks its nesting, migrates it and validates it against the
 * schema, as a result rather than a throw, so a caller can point at each offending value (`issues`).
 */
export class DocumentParser {
  readonly #input: unknown;

  constructor(input: unknown) {
    this.#input = input;
  }

  result(): ParseResult {
    const tooDeep = this.#nestingIssues();
    if (tooDeep.length > 0) return DocumentParser.#refused(tooDeep);
    const { document: migrated, interactionFileIndexes } = this.#migrate();
    const result = documentSchema.safeParse(migrated);
    if (!result.success) {
      return DocumentParser.#refused(
        result.error.issues.map((issue) => {
          const path = issue.path.filter((key): key is string | number => typeof key !== "symbol");
          return {
            code: DocumentParser.#issueCode(issue, path, migrated),
            path: DocumentParser.#pathInFile(path, interactionFileIndexes),
            message: issue.message,
          };
        }),
      );
    }
    return { ok: true, document: result.data as TtDocument };
  }

  static #valueAt(document: unknown, path: readonly (string | number)[]): unknown {
    return path.reduce<unknown>(
      (value, key) =>
        DocumentParser.#isContainer(value)
          ? (value as Record<string | number, unknown>)[key]
          : undefined,
      document,
    );
  }

  /** The code of a schema issue, read from what Zod found and where. */
  static #issueCode(
    issue: z.core.$ZodIssue,
    path: readonly (string | number)[],
    document: unknown,
  ): DocumentIssueCode {
    if (issue.code === "custom") {
      return (issue.params as { code?: DocumentIssueCode } | undefined)?.code ?? "value-unreadable";
    }
    if (path.length === 0) return "document-unreadable";
    if (issue.code === "invalid_type" && DocumentParser.#valueAt(document, path) === undefined)
      return "field-missing";
    const field = path[path.length - 1];
    if (issue.code === "invalid_value" && field === "type") return "team-type-unknown";
    if (issue.code === "invalid_value" && field === "mode") return "interaction-mode-unknown";
    if (issue.code === "invalid_format" && (field === "fill" || field === "stroke")) {
      return "colour-unreadable";
    }
    return "value-unreadable";
  }

  static #refused(issues: DocumentIssue[]): ParseResult {
    return {
      ok: false,
      error: issues.map((i) => `${i.path.join(".") || "(root)"}: ${i.message}`).join("; "),
      issues,
    };
  }

  /**
   * Each container at the first level beyond {@link MAX_NESTING_DEPTH}, up to
   * {@link MAX_NESTING_ISSUES}, walked with an explicit stack: these documents overflow a recursive
   * walk. A path is built only for an issue, so memory grows with the containers, not their depth.
   */
  #nestingIssues(): DocumentIssue[] {
    const input = this.#input;
    const issues: DocumentIssue[] = [];
    if (!DocumentParser.#isContainer(input)) return issues;
    // A caller in JavaScript may put one container in several places, or inside itself: walking it
    // again at a level no deeper than before finds nothing new, and would grow exponentially.
    const deepestWalk = new WeakMap<object, number>();
    const open: OpenContainer[] = [];
    const enter = (container: object, keyInParent?: string | number): void => {
      deepestWalk.set(container, open.length);
      open.push(new OpenContainer(container, keyInParent));
    };
    enter(input);
    while (open.length > 0 && issues.length < MAX_NESTING_ISSUES) {
      const current = open[open.length - 1]!;
      if (current.isRead()) {
        open.pop();
        continue;
      }
      const { key, value: entry } = current.nextEntry();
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

  /**
   * v1's interactions were edges without geometry and are dropped; v2 placed them and added
   * `flows`, v3 `annotations`. From v2 on, an interaction without position or size is refused:
   * dropped, it would vanish from the file on the next save.
   */
  #migrate(): Migration {
    const input = this.#input;
    if (input == null || typeof input !== "object") {
      return { document: input, interactionFileIndexes: [] };
    }
    const doc = input as Record<string, unknown>;
    const next: Record<string, unknown> = { ...doc };
    delete next.showFlowOfChange; // v1 flag, gone in v2
    next.version = DOCUMENT_VERSION;
    if (typeof next.title !== "string") next.title = "Untitled team topology";
    if (!Array.isArray(next.nodes)) next.nodes = [];
    const dropsEdgeInteractions = doc.version === EDGE_INTERACTIONS_VERSION;
    const keptInteractions = Array.isArray(next.interactions)
      ? next.interactions
          .map((interaction: unknown, fileIndex) => ({ interaction, fileIndex }))
          .filter(
            ({ interaction }) =>
              !dropsEdgeInteractions || DocumentParser.#isPlacedShape(interaction),
          )
      : [];
    next.interactions = keptInteractions.map(({ interaction }) => interaction);
    if (!Array.isArray(next.flows)) next.flows = [];
    if (!Array.isArray(next.annotations)) next.annotations = [];
    return {
      document: next,
      interactionFileIndexes: keptInteractions.map(({ fileIndex }) => fileIndex),
    };
  }

  static #isPlacedShape(value: unknown): boolean {
    return value != null && typeof value === "object" && "position" in value && "size" in value;
  }

  /**
   * An issue's path in the input rather than in the migrated document: an editor points at the
   * file, and every legacy interaction dropped before an invalid one would shift its index.
   */
  static #pathInFile(
    path: (string | number)[],
    interactionFileIndexes: readonly number[],
  ): (string | number)[] {
    const [collection, index, ...rest] = path;
    if (collection !== "interactions" || typeof index !== "number") return path;
    const fileIndex = interactionFileIndexes[index];
    return fileIndex === undefined ? path : [collection, fileIndex, ...rest];
  }
}

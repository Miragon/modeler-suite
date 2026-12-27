import {
  CURRENT_SCHEMA_VERSION,
  validateMap,
  type WardleyMap,
} from "@miragon/wardley-schema-model";
import { ParseFinding, type ParseDiagnostic } from "./diagnostics.js";
import { CommentStripper, DslLine, keywordOf, parseCoords } from "./lexer.js";
import { DefinedFields } from "./defined-fields.js";
import type { UrlReferenceHint } from "./serializer.js";
import { LinkEdges, LinkLine } from "./links.js";
import { KeptLines } from "./kept-lines.js";
import { UrlReferences, type UrlAddress } from "./url-references.js";
import type { PassthroughEntry, PendingLink, UrlDefinition } from "./pending-statements.js";
import { ReadingState } from "./reading-state.js";
import { ConfigStatements } from "./config-statements.js";
import { PipelineBlocks } from "./pipeline-blocks.js";
import { ElementStatements } from "./element-statements.js";
import { PendingResolution } from "./pending-resolution.js";

export type { UrlAddress } from "./url-references.js";

export interface ParseResult {
  readonly map: WardleyMap;
  readonly diagnostics: readonly ParseDiagnostic[];
}

/**
 * Where a parse read its statements: 1-based source lines per statement key, the keys the
 * serializer writes the statements under (`config:<keyword>`, `url:<definition name>`,
 * `element:<id>`, `child:<id>` for a pipeline block's child, `evolve:<id>`, `edge:<id>`). A
 * secondary line also feeds the statement: a legacy `buy X` line, or a repeated config or evolve
 * line that the primary one replaces.
 */
export interface SourceMap {
  readonly primaryLineOf: ReadonlyMap<string, number>;
  readonly secondaryLinesOf: ReadonlyMap<string, readonly number[]>;
  /** Per rawPassthrough entry (same index). */
  readonly passthrough: readonly { readonly line: number; readonly isComment: boolean }[];
  /** The `{` and `}` lines of each pipeline block, by pipeline id. */
  readonly blocks: ReadonlyMap<string, { readonly open?: number; readonly close?: number }>;
  /** Pipelines written without a range: their children span it. */
  readonly rangeFromChildren: ReadonlySet<string>;
  readonly urlReferences: ReadonlyMap<string, UrlReferenceHint>;
  /** Every url definition in source order, the replaced and unused ones included. */
  readonly urlAddresses: readonly UrlAddress[];
}

/**
 * Keyword-differentiated coordinates (component/anchor/note = [visibility, maturity];
 * pipeline = [maturityStart, maturityEnd]). Unknown lines land in `rawPassthrough`.
 */
export function parseDSL(text: string): WardleyMap {
  return parseDSLWithDiagnostics(text).map;
}

/**
 * Like `parseDSL`, but additionally returns findings with line numbers (uninterpretable lines,
 * unresolved references, clamped coordinates) — for editor feedback instead of silent loss.
 */
export function parseDSLWithDiagnostics(text: string): ParseResult {
  return MapReader.readMap(text).result;
}

/** Like `parseDSLWithDiagnostics`, plus the source lines each statement was read from. */
export function parseDSLWithSourceMap(
  text: string,
): ParseResult & { readonly sourceMap: SourceMap } {
  const reading = MapReader.readMap(text);
  return { ...reading.result, sourceMap: reading.sourceMap };
}

/** What the source map of a parse reads besides the reader's own records. */
interface SourceMapParts {
  readonly removedFromPassthrough: ReadonlySet<number>;
  readonly usedDefinitions: ReadonlySet<UrlDefinition>;
  readonly urlReferences: ReadonlyMap<string, UrlReferenceHint>;
  readonly edgeLineById: ReadonlyMap<string, number>;
  readonly kept: readonly PassthroughEntry[];
}

interface MapReading {
  readonly result: ParseResult;
  readonly sourceMap: SourceMap;
  readonly declaredNames: ReadonlySet<string>;
  /** Link-shaped lines read as their keyword's statement because their names were not declared. */
  readonly keywordLinks: readonly PendingLink[];
}

/**
 * Reads a map's text line by line: the comments, the pipeline blocks' braces and the links, and
 * hands each statement to the reader of its keyword (`ConfigStatements`, `PipelineBlocks`,
 * `ElementStatements`); `PendingResolution` applies what waits for the whole map.
 */
class MapReader {
  readonly #state = new ReadingState();
  readonly #config = new ConfigStatements(this.#state);
  readonly #blocks = new PipelineBlocks(this.#state);
  readonly #statements = new ElementStatements(this.#state);
  readonly #pendingLinks: PendingLink[] = [];
  readonly #keywordLinks: PendingLink[] = [];
  readonly #comments = new CommentStripper();
  readonly #linkNames: ReadonlySet<string>;

  constructor(linkNames: ReadonlySet<string>) {
    this.#linkNames = linkNames;
  }

  /**
   * Links are read before statements, as names may begin with a keyword (`Component -> X`); a link
   * has no `[a, b]` tuple before its `;`. A line that could also be its keyword's statement is a
   * link only when both names are declared.
   */
  #readsAsLink(line: string, kw: string, after: string): boolean {
    const state = this.#state;
    const link = parseCoords(new DslLine(line).linkCore())
      ? null
      : new LinkLine(line, state.lineNo, state.currentLine).read();
    if (!link) return false;
    if (!LinkLine.couldBeStatement(line, kw, after)) {
      this.#pendingLinks.push(link);
      return true;
    }
    const declared = this.#linkNames;
    const written = LinkLine.namesAsWritten(link);
    const leftDeclared = declared.has(link.left) || declared.has(written.left);
    if (leftDeclared && (declared.has(link.right) || declared.has(written.right))) {
      this.#pendingLinks.push({ ...link, writtenNames: written });
      return true;
    }
    this.#keywordLinks.push(link);
    if (leftDeclared) {
      const message = `Link: "${link.right}" not found; read as a "${kw}" statement`;
      state.diag("keyword-link-element-not-found", message);
    }
    return false;
  }

  read(text: string): MapReading {
    const state = this.#state;
    const sourceLines = text.split(/\r?\n/);
    // The newline that ends the last line does not start another one; inside an unclosed block
    // comment that phantom line would otherwise be kept and grow the file by one line per save.
    if (sourceLines.length > 1 && sourceLines[sourceLines.length - 1] === "") sourceLines.pop();
    let blockCommentStart: { readonly line: number; readonly text: string } | null = null;
    for (let i = 0; i < sourceLines.length; i++) {
      // A carriage return left over from a `\r\r\n` ending would become part of a kept comment,
      // and the serializer's line break would then turn it into a line ending of its own.
      const raw = MapReader.#withoutTrailingCarriageReturns(sourceLines[i]!);
      state.moveTo(i + 1, raw);

      const stripped = this.#comments.strip(raw);
      if (!this.#comments.insideBlockComment) blockCommentStart = null;
      else blockCommentStart ??= { line: state.lineNo, text: state.currentLine };
      for (const fragment of stripped.comments) state.keepComment(fragment);
      this.#readCode(stripped.code.trim());
    }
    this.#blocks.endUnclosed();
    if (blockCommentStart) {
      const { line, text: startText } = blockCommentStart;
      state.diag(
        "block-comment-unclosed",
        'Block comment "/*" is never closed: the rest of the file is a comment',
        line,
        startText,
      );
    }
    return this.#finish();
  }

  /**
   * Braces are structural tokens: `{` at the start of a line, and `}` there while a block is open
   * or on its own; `}` also ends a block line. A name starting with `}` stays a name.
   */
  #readCode(code: string): void {
    const blocks = this.#blocks;
    let statement = code;
    for (;;) {
      if (statement.startsWith("{")) blocks.open();
      else if (statement.startsWith("}") && (blocks.isOpen || statement === "}")) {
        blocks.close();
      } else break;
      statement = statement.slice(1).trim();
    }
    const closesBlock = blocks.isOpen && statement.endsWith("}");
    if (closesBlock) statement = statement.slice(0, -1).trim();
    if (statement) this.#readStatement(statement);
    if (closesBlock) blocks.closeAtLineEnd();
  }

  #readStatement(line: string): void {
    const kw = keywordOf(line);
    const after = line.slice(kw.length).trim();
    if (this.#blocks.isOpen && kw === "component" && this.#blocks.readChild(after)) return;
    this.#blocks.forgetLastPipeline();
    if (this.#readsAsLink(line, kw, after)) return;

    if (!this.#config.read(kw, line, after)) this.#readElementStatement(kw, line, after);
  }

  #readElementStatement(kw: string, line: string, after: string): void {
    const statements = this.#statements;
    switch (kw) {
      case "anchor":
        return statements.readAnchor(line, after);
      case "component":
      case "market":
      case "ecosystem":
        if (!statements.pushComponent(after, kw)) this.#state.failed(line);
        return;
      case "note":
        return statements.readNote(line, after);
      case "pipeline":
        return this.#blocks.readPipeline(line, after);
      case "evolve":
        return statements.readEvolve(line, after);
      case "annotation":
        return statements.readAnnotation(line, after);
      case "line":
        return statements.readDrawing(line, after);
      case "pioneers":
      case "settlers":
      case "townplanners":
        return statements.readAttitude(line, after, kw);
      case "url":
        return statements.readUrlDefinition(line, after);
      case "build":
      case "buy":
      case "outsource":
        return statements.readMethod(line, after, kw);
      case "accelerator":
      case "deaccelerator":
        return statements.readAccelerator(line, after, kw);
      case "submap":
        return statements.readSubmap(line, after);
      default:
        return this.#readUnknown(line);
    }
  }

  /** A link whose name holds a tuple (`A [x] -> B`) still reads as one; any other line is kept. */
  #readUnknown(line: string): void {
    const state = this.#state;
    const link = new LinkLine(line, state.lineNo, state.currentLine).read();
    if (link) this.#pendingLinks.push(link);
    else {
      const unknown = ParseFinding.unknownStatement(line);
      state.keep(line, unknown.code, unknown.message);
    }
  }

  #finish(): MapReading {
    const state = this.#state;
    const keptLines = new KeptLines(state.reportAt);
    const removedFromPassthrough = keptLines.replacedConfigLines(
      this.#config.unusedLines,
      this.#config.config,
    );
    const resolution = new PendingResolution(state, {
      pipelines: this.#blocks.pending,
      evolves: this.#statements.pendingEvolve,
      methods: this.#statements.pendingMethod,
    });
    resolution.resolve();
    const urlReferences = new Map<string, UrlReferenceHint>();
    const usedDefinitions = new Set<UrlDefinition>();
    const keptDefinitions = state.resolveUrlReferences(
      new UrlReferences(
        { refs: this.#statements.pendingUrlRefs, definitions: this.#statements.urlDefinitions },
        state.reportAt,
      ),
      (element, definition) => {
        if (definition) usedDefinitions.add(definition);
        urlReferences.set(
          element.id,
          definition ? { kind: "definition", name: definition.name } : { kind: "embedded" },
        );
      },
    );
    for (const definition of keptDefinitions) {
      state.keepLine(
        `url ${definition.name} [${definition.address}]`,
        definition.lineNo,
        definition.text,
      );
    }

    const declaredNames = state.declaredNames();
    const edgeLineById = new Map<string, number>();
    const edges = new LinkEdges({
      idOfName: (name) => state.idOfName(name),
      unresolved: (link, missing) => {
        state.keepLine(link.raw, link.lineNo, link.text);
        state.diag(
          "link-element-not-found",
          `Link: "${missing}" not found`,
          link.lineNo,
          link.text,
        );
      },
      labelOf: (link) => link.label && state.readText(link.label, link.lineNo, link.text),
      built: (edge, link) => edgeLineById.set(edge.id, link.lineNo),
    }).build(this.#pendingLinks);

    const kept = state.passthrough.filter((_, index) => !removedFromPassthrough.has(index));
    const rawPassthrough = keptLines.withoutClosersOfKeptComments(kept);
    const sourceMap = this.#sourceMap(resolution, {
      removedFromPassthrough,
      usedDefinitions,
      urlReferences,
      edgeLineById,
      kept,
    });
    const map = new DefinedFields({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      config: this.#config.config,
      elements: [...state.elements],
      edges,
      rawPassthrough: rawPassthrough.length ? rawPassthrough : undefined,
    }).fields as WardleyMap;
    return {
      result: { map: validateMap(map), diagnostics: state.diagnostics },
      sourceMap,
      declaredNames,
      keywordLinks: this.#keywordLinks,
    };
  }

  #sourceMap(resolution: PendingResolution, parts: SourceMapParts): SourceMap {
    const state = this.#state;
    const primaryLineOf = new Map<string, number>();
    const secondaryLinesOf = new Map<string, number[]>();
    const addSecondary = (key: string, line: number) => {
      const lines = secondaryLinesOf.get(key) ?? [];
      lines.push(line);
      secondaryLinesOf.set(key, lines);
    };
    // The last line wins; the earlier ones would take over once it is gone.
    const addRepeated = (key: string, lines: readonly number[] | undefined) => {
      if (!lines?.length) return;
      primaryLineOf.set(key, lines[lines.length - 1]!);
      for (const line of lines.slice(0, -1)) addSecondary(key, line);
    };
    for (const [keyword, lines] of this.#config.linesByKeyword) {
      addRepeated(`config:${keyword}`, lines);
    }
    for (const unused of this.#config.unusedLines) {
      if (parts.removedFromPassthrough.has(unused.index)) {
        addSecondary(`config:${unused.keyword}`, unused.line);
      }
    }
    for (const definition of parts.usedDefinitions) {
      primaryLineOf.set(`url:${definition.name}`, definition.lineNo);
    }
    for (const el of state.elements) {
      const isChild = el.elementType === "component" && el.pipelineId !== undefined;
      const key = `${isChild ? "child" : "element"}:${el.id}`;
      const line = state.declarationLineOf(el.id);
      if (line !== undefined) primaryLineOf.set(key, line);
      for (const methodLine of resolution.methodLinesById.get(el.id) ?? []) {
        addSecondary(key, methodLine);
      }
      addRepeated(`evolve:${el.id}`, resolution.evolveLinesById.get(el.id));
    }
    for (const [id, line] of parts.edgeLineById) primaryLineOf.set(`edge:${id}`, line);
    const blocks = new Map<string, { open?: number; close?: number }>();
    for (const [pipeline, lines] of this.#blocks.blockLines) {
      const id = resolution.pipelineIds.get(pipeline);
      if (id !== undefined) blocks.set(id, lines);
    }
    return {
      primaryLineOf,
      secondaryLinesOf,
      passthrough: parts.kept.map((entry) => ({ line: entry.lineNo, isComment: entry.isComment })),
      blocks,
      rangeFromChildren: resolution.rangeFromChildren,
      urlReferences: parts.urlReferences,
      urlAddresses: this.#statements.urlAddresses,
    };
  }

  static readMap(text: string): MapReading {
    const reading = new MapReader(new Set()).read(text);
    // `Title Search -> X` is a link only when both names are declared, maybe further down the file:
    // the first reading collects the names. Read either way, such a line declares no name a link can
    // reach (a declaration among them has the ";" in its name), so the second reading sees the same.
    const needsDeclaredNames = reading.keywordLinks.some((link) =>
      LinkLine.leftNameIsDeclared(link, reading.declaredNames),
    );
    return needsDeclaredNames ? new MapReader(reading.declaredNames).read(text) : reading;
  }

  static #withoutTrailingCarriageReturns(line: string): string {
    let end = line.length;
    while (end > 0 && line[end - 1] === "\r") end--;
    return line.slice(0, end);
  }
}

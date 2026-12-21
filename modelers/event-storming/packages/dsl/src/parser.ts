import {
  ATTACHABLE_STICKY_KINDS,
  CURRENT_SCHEMA_VERSION,
  HOST_STICKY_KINDS,
  validateBoard,
  type BoardConfig,
  type BoardEdge,
  type BoardLevel,
  type BoardElement,
  type Coordinate,
  type DrawingElement,
  type DrawingStrokeStyle,
  type ElementType,
  type EventStormingBoard,
  type NoteAlign,
  type NoteAlignHorizontal,
  type NoteAlignVertical,
  type NoteElement,
} from "@miragon/event-storming-schema-model";
import { keywordOf, parseCoords, Lexer } from "./lexer.js";
import { IdAllocator, STICKY_ID_PREFIXES } from "./ids.js";
import { StormComments } from "./comments.js";
import type { ParseDiagnosticCode } from "./diagnostic-codes.js";

const KNOWN_STYLES: ReadonlySet<string> = new Set(["classic", "dark"]);

const ATTACHABLE_KINDS: ReadonlySet<string> = new Set(ATTACHABLE_STICKY_KINDS);

const HOST_KINDS: ReadonlySet<string> = new Set(HOST_STICKY_KINDS);

const KNOWN_LEVELS: ReadonlySet<string> = new Set(["big-picture", "process", "design"]);

// The 8 sticky kinds — the only legal arrow endpoints (mirrors validateBoard's contract).
const STICKY_KINDS: ReadonlySet<string> = new Set(Object.keys(STICKY_ID_PREFIXES));

interface PendingArrow {
  readonly left: string;
  readonly right: string;
  /** Annotation text after `;`. */
  readonly label?: string;
  readonly raw: string;
  readonly lineNo: number;
}

/** `(on …)` attachment — host referenced BY NAME, resolution deferred like arrow endpoints. */
interface PendingAttachment {
  /** Index into `elements` of the attachable sticky. */
  readonly index: number;
  readonly host: string;
  readonly raw: string;
  readonly lineNo: number;
}

interface ParsedSticky {
  readonly name: string;
  readonly coords: { x: number; y: number };
  /** Color override `(color …)` — supported on every element line. */
  readonly color?: string;
  /** Attachment `(on <Host Name>)` — host name still undecoded, resolved by the caller. */
  readonly host?: string;
  /** Explicit `(id …)` — the caller claims it (duplicate ⇒ diagnostic + fresh id). */
  readonly id?: string;
  /** The matched `(id …)` text when present but unreadable (illegal charset). */
  readonly idInvalid?: string;
  /** A `(size …)` suffix appeared — only notes support it, the caller reports a diagnostic. */
  readonly sizeSuffix?: boolean;
  /** An `(align …)` suffix appeared — only notes support it, the caller reports a diagnostic. */
  readonly alignSuffix?: boolean;
}

/**
 * A finding of the parser: `line` is 1-based, `text` the trimmed source line (without its comments
 * only for the `pin-host-*` and `arrow-*` codes, found after the line scan).
 */
export interface ParseDiagnostic {
  readonly line: number;
  /** The kind of finding, one of `PARSE_DIAGNOSTIC_CODES`: what a program switches on. */
  readonly code: ParseDiagnosticCode;
  readonly message: string;
  readonly text: string;
}

export interface ParseResult {
  readonly board: EventStormingBoard;
  readonly diagnostics: readonly ParseDiagnostic[];
}

/**
 * Reads `.storm` text line by line; coordinates are `[x, y]` in unbounded board pixels, optional
 * (`[0, 0]`). Unknown lines land in `rawPassthrough`.
 */
export function parseDSL(text: string): EventStormingBoard {
  return parseDSLWithDiagnostics(text).board;
}

/** Like `parseDSL`, with the findings by line, so an editor shows what it could not read. */
export function parseDSLWithDiagnostics(text: string): ParseResult {
  return new StormParser().parse(text);
}

/** One read of a `.storm` text: the lines in order, then the arrows and pins they refer to. */
class StormParser {
  readonly #diagnostics: ParseDiagnostic[] = [];
  readonly #ids = new IdAllocator();
  readonly #nameToId = new Map<string, string>();
  readonly #elements: BoardElement[] = [];
  readonly #rawPassthrough: string[] = [];
  readonly #pendingArrows: PendingArrow[] = [];
  readonly #pendingAttachments: PendingAttachment[] = [];
  #config: BoardConfig = { title: "Untitled Board" };
  readonly #comments = new StormComments();
  #lineNo = 0;
  #currentLine = "";

  parse(text: string): ParseResult {
    const sourceLines = text.split(/\r?\n/);
    for (let i = 0; i < sourceLines.length; i++) {
      const raw = sourceLines[i]!;
      // The empty piece after a final newline is no line: inside an open block comment it would be
      // kept as one, and every save would append another blank line.
      if (raw === "" && i === sourceLines.length - 1) continue;
      this.#lineNo = i + 1;
      this.#currentLine = raw.trim();
      const { code, comments } = this.#comments.strip(raw);
      this.#rawPassthrough.push(...comments);
      const line = code.trim();
      if (line) this.#readLine(line);
    }
    this.#resolveAttachments();
    const edges = this.#resolveArrows();
    const board = StormParser.#compact({
      schemaVersion: CURRENT_SCHEMA_VERSION,
      config: this.#config,
      elements: this.#elements,
      edges,
      rawPassthrough: this.#rawPassthrough.length ? this.#rawPassthrough : undefined,
    }) as EventStormingBoard;
    return { board: validateBoard(board), diagnostics: this.#diagnostics };
  }

  #readLine(line: string): void {
    const kw = keywordOf(line);
    const after = line.slice(kw.length).trim();
    if (this.#isArrowLine(kw, line) && this.#pushArrow(line)) return;
    if (STICKY_KINDS.has(kw)) {
      this.#readSticky(kw as ElementType, after, line);
      return;
    }
    switch (kw) {
      case "title":
        this.#config = { ...this.#config, title: after };
        break;
      case "style": {
        const s = after.toLowerCase();
        if (KNOWN_STYLES.has(s)) this.#config = { ...this.#config, style: s as "classic" | "dark" };
        else this.#failed(line, "style-unknown");
        break;
      }
      case "level": {
        const l = after.toLowerCase();
        if (KNOWN_LEVELS.has(l)) this.#config = { ...this.#config, level: l as BoardLevel };
        else this.#failed(line, "level-unknown");
        break;
      }
      case "note":
        this.#readNote(after, line);
        break;
      case "line":
        this.#readDrawing(after, line);
        break;
      default:
        // Unknown keyword: try as an arrow (e.g. `A -> B; async`), otherwise keep raw.
        if (!this.#pushArrow(line)) this.#rawPassthrough.push(line);
    }
  }

  /**
   * Arrows come first, since a sticky name may start with a keyword (`Command -> X`); an arrow has
   * no coordinates before its `;`. A `title` holding `->` is an arrow only when its left side is a
   * declared sticky ("Title Page").
   */
  #isArrowLine(kw: string, line: string): boolean {
    const semi = line.indexOf(";");
    const beforeAnnotation = semi >= 0 ? line.slice(0, semi) : line;
    const titleAsArrow = (): boolean => {
      const arrow = StormParser.#splitArrow(beforeAnnotation.trim());
      return arrow !== null && this.#nameToId.has(new Lexer(arrow.left).decodeName());
    };
    return (kw !== "title" || titleAsArrow()) && !parseCoords(beforeAnnotation);
  }

  /** Tries to capture a line as an arrow. Returns true when consumed. */
  #pushArrow(line: string): boolean {
    const semi = line.indexOf(";");
    const core = semi >= 0 ? line.slice(0, semi).trim() : line;
    const arrowLabel = semi >= 0 ? line.slice(semi + 1).trim() : "";
    const arrow = StormParser.#splitArrow(core);
    if (!arrow) return false;
    this.#pendingArrows.push({
      left: arrow.left,
      right: arrow.right,
      ...(arrowLabel ? { label: arrowLabel } : {}),
      raw: line,
      lineNo: this.#lineNo,
    });
    return true;
  }

  #diag(
    code: ParseDiagnosticCode,
    message: string,
    atLine = this.#lineNo,
    text = this.#currentLine,
  ): void {
    this.#diagnostics.push({ line: atLine, code, message, text });
  }

  /** Passthrough for a line that looks like a known construct but cannot be parsed. */
  #failed(line: string, code: ParseDiagnosticCode): void {
    this.#rawPassthrough.push(line);
    this.#diag(code, "Couldn't read this line. It stays in the file unchanged.");
  }

  /** An explicit `(id …)` the element may keep; `undefined` lets the caller derive one. */
  #claimedId(
    suffix: {
      id?: string | undefined;
      idInvalid?: string | undefined;
      invalid?: string | undefined;
    },
    kind: "sticky" | "note" | "drawing",
  ): string | undefined {
    const unreadable = suffix.idInvalid ?? suffix.invalid;
    if (unreadable) {
      this.#diag(
        "id-unreadable",
        `Couldn't read the id “${unreadable.trim()}”. An id has letters, digits, “_” or “-”, as in (id order_1).`,
      );
    }
    if (suffix.id === undefined) return undefined;
    if (this.#ids.claim(suffix.id)) return suffix.id;
    if (IdAllocator.isReserved(suffix.id)) {
      this.#diag(
        "id-reserved",
        `The id “${suffix.id}” belongs to the board itself, so this ${kind} got a new id.`,
      );
    } else {
      this.#diag(
        "id-duplicate",
        `The id “${suffix.id}” is already taken, so this ${kind} got a new id.`,
      );
    }
    return undefined;
  }

  #readSticky(kw: ElementType, after: string, line: string): void {
    const node = StormParser.#sticky(after);
    if (!node) {
      this.#failed(line, "sticky-unreadable");
      return;
    }
    const id =
      this.#claimedId(node, "sticky") ?? this.#ids.alloc(STICKY_ID_PREFIXES[kw]!, node.name);
    this.#elements.push(
      StormParser.#compact({
        id,
        elementType: kw,
        label: node.name,
        position: StormParser.#position(node.coords.x, node.coords.y),
        color: node.color,
      }) as BoardElement,
    );
    if (!this.#nameToId.has(node.name)) this.#nameToId.set(node.name, id);
    if (node.host !== undefined) {
      if (ATTACHABLE_KINDS.has(kw)) {
        this.#pendingAttachments.push({
          index: this.#elements.length - 1,
          host: node.host,
          raw: line,
          lineNo: this.#lineNo,
        });
      } else {
        this.#diag(
          "pin-not-allowed",
          `A ${kw} can't be pinned. Only an actor, a hotspot or a note takes (on …).`,
        );
      }
    }
    if (node.sizeSuffix) {
      this.#diag("size-not-allowed", `A ${kw} can't be resized. Only a note takes (size …).`);
    }
    if (node.alignSuffix) {
      this.#diag("align-not-allowed", `A ${kw} can't be aligned. Only a note takes (align …).`);
    }
  }

  #readNote(after: string, line: string): void {
    const split = new Lexer(after).splitAtCoords();
    if (!split && after.includes("[")) {
      this.#failed(line, "note-unreadable");
      return;
    }
    // Suffixes only after the coordinates, as on a sticky; `(on …)` first, as it runs to the final
    // `)`.
    const on = new Lexer(split ? split.suffix : after).parseOn();
    const al = new Lexer(on.rest).parseAlign();
    const sz = new Lexer(al.rest).parseSize();
    const idp = new Lexer(sz.rest).parseId();
    const col = new Lexer(idp.rest).parseColor();
    if (al.invalid) {
      this.#diag(
        "align-unreadable",
        `Couldn't read the alignment “${al.invalid.trim()}”. Write (align left|center|right top|middle|bottom).`,
      );
    }
    if (sz.invalid) {
      this.#diag(
        "size-unreadable",
        `Couldn't read the size “${sz.invalid.trim()}”. Write (size <w>x<h>) with positive numbers.`,
      );
    }
    const textPart = new Lexer((split ? split.name : col.rest).trim()).decodeName();
    const id = this.#claimedId(idp, "note") ?? this.#ids.alloc("note", textPart || "note");
    const note: NoteElement = StormParser.#compact({
      id,
      elementType: "note",
      label: textPart,
      position: split
        ? StormParser.#position(split.coords.a, split.coords.b)
        : StormParser.#position(0, 0),
      color: col.color,
      size: sz.size,
      align: StormParser.#modelAlign(al.align),
    }) as NoteElement;
    this.#elements.push(note);
    if (on.host !== undefined) {
      this.#pendingAttachments.push({
        index: this.#elements.length - 1,
        host: on.host,
        raw: line,
        lineNo: this.#lineNo,
      });
    }
  }

  /** A freeform drawing: `line [[x,y], [x,y], …] (closed) (dashed) (color x)`. */
  #readDrawing(after: string, line: string): void {
    const col = new Lexer(after).parseColor();
    const multi = new Lexer(col.rest).parseMultiCoords();
    if (!multi || multi.tuples.length < 2) {
      this.#failed(line, "drawing-unreadable");
      return;
    }
    const onDrawing = new Lexer(multi.rest).parseOn();
    if (onDrawing.host !== undefined) {
      this.#diag(
        "pin-not-allowed",
        "A drawing can't be pinned. Only an actor, a hotspot or a note takes (on …).",
      );
    }
    const szDrawing = new Lexer(onDrawing.rest).parseSize();
    if (szDrawing.size || szDrawing.invalid) {
      this.#diag("size-not-allowed", "A drawing can't be resized. Only a note takes (size …).");
    }
    const alDrawing = new Lexer(onDrawing.rest).parseAlign();
    if (alDrawing.align || alDrawing.invalid) {
      this.#diag("align-not-allowed", "A drawing can't be aligned. Only a note takes (align …).");
    }
    const idDrawing = new Lexer(onDrawing.rest).parseId();
    const flags = onDrawing.rest.toLowerCase();
    const strokeStyle: DrawingStrokeStyle | undefined = flags.includes("(dashed)")
      ? "dashed"
      : flags.includes("(dotted)")
        ? "dotted"
        : undefined;
    const points = multi.tuples.map((t) => StormParser.#position(t.a, t.b));
    const drawing: DrawingElement = {
      id: this.#claimedId(idDrawing, "drawing") ?? this.#ids.alloc("draw", "line"),
      elementType: "drawing",
      label: "",
      position: points[0]!,
      points,
      ...(flags.includes("(closed)") ? { closed: true } : {}),
      ...(strokeStyle ? { strokeStyle } : {}),
      ...(col.color ? { color: col.color } : {}),
    };
    this.#elements.push(drawing);
  }

  /** An arrow end or `(on …)` host: `#id` an id, anything else a label, with no fallback across. */
  #resolve(token: string): BoardElement | undefined {
    if (token.startsWith("#")) {
      const id = token.slice(1);
      return this.#elements.find((e) => e.id === id);
    }
    const id = this.#nameToId.get(new Lexer(token).decodeName());
    return id !== undefined ? this.#elements.find((e) => e.id === id) : undefined;
  }

  /**
   * Deferred, so a host may come after its attacher. A failed pin leaves the sticky unpinned and
   * its line otherwise represented.
   */
  #resolveAttachments(): void {
    for (const att of this.#pendingAttachments) {
      const host = this.#resolve(att.host);
      if (!host) {
        this.#diag(
          "pin-host-not-found",
          `There's no “${att.host}” on the board to pin this to.`,
          att.lineNo,
          att.raw,
        );
        continue;
      }
      if (!HOST_KINDS.has(host.elementType)) {
        this.#diag(
          "pin-host-not-allowed",
          `“${att.host}” is a ${host.elementType}. An actor, a hotspot or a note is pinned to an event, a command, an aggregate, a policy, a read model or an external system.`,
          att.lineNo,
          att.raw,
        );
        continue;
      }
      this.#elements[att.index] = {
        ...this.#elements[att.index]!,
        attachedTo: host.id,
      } as BoardElement;
    }
  }

  #resolveArrows(): BoardEdge[] {
    let arrowN = 0;
    // A sticky's `(id arrow_N)` may hold an arrow's id; diagram-js has one id namespace for both.
    const elementIds = new Set(this.#elements.map((e) => e.id));
    const nextArrowId = (): string => {
      let id = `arrow_${++arrowN}`;
      while (elementIds.has(id)) id = `arrow_${++arrowN}`;
      return id;
    };
    const edges: BoardEdge[] = [];
    for (const arrow of this.#pendingArrows) {
      const from = this.#resolve(arrow.left);
      const to = this.#resolve(arrow.right);
      if (!from || !to) {
        this.#rawPassthrough.push(arrow.raw);
        if (!from) {
          this.#diag(
            "arrow-source-not-found",
            `This arrow starts at “${arrow.left}”, which isn't on the board.`,
            arrow.lineNo,
            arrow.raw,
          );
        } else {
          this.#diag(
            "arrow-target-not-found",
            `This arrow points to “${arrow.right}”, which isn't on the board.`,
            arrow.lineNo,
            arrow.raw,
          );
        }
        continue;
      }
      // Only `#id` reaches a note or drawing; such an edge is dropped losslessly, as validateBoard
      // would reject it.
      const nonSticky = !STICKY_KINDS.has(from.elementType)
        ? ([arrow.left, from] as const)
        : !STICKY_KINDS.has(to.elementType)
          ? ([arrow.right, to] as const)
          : undefined;
      if (nonSticky) {
        this.#rawPassthrough.push(arrow.raw);
        this.#diag(
          "arrow-end-not-allowed",
          `“${nonSticky[0]}” is a ${nonSticky[1].elementType}, and an arrow only connects stickies.`,
          arrow.lineNo,
          arrow.raw,
        );
        continue;
      }
      edges.push(
        StormParser.#compact({
          id: nextArrowId(),
          edgeType: "arrow",
          from: from.id,
          to: to.id,
          label: arrow.label,
        }) as BoardEdge,
      );
    }
    return edges;
  }

  /** Board pixels, unbounded: no clamping on the free canvas. */
  static #position(x: number, y: number): Coordinate {
    return { x, y };
  }

  /** Splits `A -> B` at the FIRST arrow — plain indexOf, immune to regex backtracking. */
  static #splitArrow(core: string): { left: string; right: string } | null {
    const arrow = core.indexOf("->");
    if (arrow <= 0) return null;
    const left = core.slice(0, arrow).trim();
    const right = core.slice(arrow + 2).trim();
    return left && right ? { left, right } : null;
  }

  static #compact<T extends Record<string, unknown>>(obj: T): T {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(obj)) if (v !== undefined) out[k] = v;
    return out as T;
  }

  /** `(align <h> <v>)` as the model holds it: default axes dropped, both default means none. */
  static #modelAlign(
    align: { horizontal: NoteAlignHorizontal; vertical: NoteAlignVertical } | undefined,
  ): NoteAlign | undefined {
    if (!align) return undefined;
    const out = StormParser.#compact({
      horizontal: align.horizontal === "left" ? undefined : align.horizontal,
      vertical: align.vertical === "top" ? undefined : align.vertical,
    }) as NoteAlign;
    return Object.keys(out).length ? out : undefined;
  }

  /**
   * Reads `<name> [x, y] [(color …)] [(id …)] [(on …)]`, the suffixes only after the coordinates,
   * so a name may hold parentheses, and `(on …)` first. Without coordinates the sticky stands at
   * `[0, 0]`; an unreadable tuple is rejected, so the caller reports it.
   */
  static #sticky(after: string): ParsedSticky | null {
    const split = new Lexer(after).splitAtCoords();
    if (split) {
      if (!split.name) return null;
      const on = new Lexer(split.suffix).parseOn();
      const idp = new Lexer(on.rest).parseId();
      const al = new Lexer(idp.rest).parseAlign();
      const sz = new Lexer(al.rest).parseSize();
      const col = new Lexer(sz.rest).parseColor();
      return StormParser.#compact({
        name: new Lexer(split.name).decodeName(),
        coords: { x: split.coords.a, y: split.coords.b },
        color: col.color ?? undefined,
        host: on.host,
        id: idp.id,
        idInvalid: idp.invalid,
        sizeSuffix: sz.size || sz.invalid ? true : undefined,
        alignSuffix: al.align || al.invalid ? true : undefined,
      }) as ParsedSticky;
    }
    if (after.includes("[")) return null;
    const on = new Lexer(after).parseOn();
    const idp = new Lexer(on.rest).parseId();
    const al = new Lexer(idp.rest).parseAlign();
    const sz = new Lexer(al.rest).parseSize();
    const col = new Lexer(sz.rest).parseColor();
    const name = col.rest.trim();
    if (!name) return null;
    return StormParser.#compact({
      name: new Lexer(name).decodeName(),
      coords: { x: 0, y: 0 },
      color: col.color ?? undefined,
      host: on.host,
      id: idp.id,
      idInvalid: idp.invalid,
      sizeSuffix: sz.size || sz.invalid ? true : undefined,
      alignSuffix: al.align || al.invalid ? true : undefined,
    }) as ParsedSticky;
  }
}

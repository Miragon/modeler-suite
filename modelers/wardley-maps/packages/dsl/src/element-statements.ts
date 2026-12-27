import type {
  AcceleratorElement,
  AnchorElement,
  AnnotationElement,
  AttitudeKind,
  ComponentElement,
  Coordinate,
  DrawingElement,
  Method,
  NoteElement,
  SubmapElement,
} from "@miragon/wardley-schema-model";
import { DefinedFields } from "./defined-fields.js";
import type { Finding } from "./diagnostics.js";
import { DslLine, METHODS } from "./lexer.js";
import { DslText } from "./names.js";
import type {
  PendingEvolve,
  PendingMethod,
  PendingUrlRef,
  UrlDefinition,
} from "./pending-statements.js";
import type { ReadingState } from "./reading-state.js";
import { StatementParts } from "./statement-parts.js";
import {
  ACCELERATOR_SUFFIXES,
  ANCHOR_SUFFIXES,
  ATTITUDE_SUFFIXES,
  COMPONENT_SUFFIXES,
  DRAWING_SUFFIXES,
  NOTE_SUFFIXES,
  SUBMAP_SUFFIXES,
  SuffixReader,
  type Report,
} from "./suffix-reader.js";
import { UrlReferences, type UrlAddress } from "./url-references.js";

/**
 * The statements that declare an element (anchors, components, notes, annotations, drawings,
 * attitudes, accelerators, submaps) and those that refer to one by name and wait for the whole map
 * (`evolve`, a legacy `buy <Name>`, `url Name [address]` and the `url(Name)` references).
 */
export class ElementStatements {
  readonly #state: ReadingState;
  readonly #pendingEvolve: PendingEvolve[] = [];
  readonly #pendingMethod: PendingMethod[] = [];
  readonly #urlDefinitions: UrlDefinition[] = [];
  readonly #urlAddresses: UrlAddress[] = [];
  readonly #pendingUrlRefs: PendingUrlRef[] = [];
  #annotationCounter = 0;

  constructor(state: ReadingState) {
    this.#state = state;
  }

  get pendingEvolve(): readonly PendingEvolve[] {
    return this.#pendingEvolve;
  }

  get pendingMethod(): readonly PendingMethod[] {
    return this.#pendingMethod;
  }

  get urlDefinitions(): readonly UrlDefinition[] {
    return this.#urlDefinitions;
  }

  /** Every url definition in source order, the replaced and unused ones included. */
  get urlAddresses(): readonly UrlAddress[] {
    return this.#urlAddresses;
  }

  get pendingUrlRefs(): readonly PendingUrlRef[] {
    return this.#pendingUrlRefs;
  }

  /** A `url(Name)` reference on the element just pushed. */
  #addUrlRef(ref: string): void {
    const state = this.#state;
    this.#pendingUrlRefs.push({
      index: state.elements.length - 1,
      ref,
      line: state.lineNo,
      text: state.currentLine,
    });
  }

  readAnchor(line: string, after: string): void {
    const state = this.#state;
    const node = new StatementParts(state.report).node(after, ANCHOR_SUFFIXES);
    if (!node) return state.failed(line);
    const label = state.nameElement(node.name, "anchor");
    const id = state.ids.alloc("anchor", label);
    const anchor: AnchorElement = new DefinedFields({
      id,
      elementType: "anchor",
      label,
      position: state.position(node.coords.a, node.coords.b),
      labelOffset: node.labelOffset,
      color: node.color,
    }).fields as AnchorElement;
    state.addElement(anchor);
    state.register(node.name, label, id);
  }

  /** `component`/`market`/`ecosystem` and `build`/`buy`/`outsource` lines with coordinates. */
  pushComponent(after: string, kw: string): boolean {
    const state = this.#state;
    const keywordMethod = METHODS.has(kw) ? (kw as Method) : undefined;
    const node = new StatementParts(state.report).node(after, COMPONENT_SUFFIXES, keywordMethod);
    if (!node) return false;
    const decorators = StatementParts.mergeLegacy(kw, node.decorators);
    const label = state.nameElement(node.name, "component");
    const id = state.ids.alloc("cmp", label);
    const component: ComponentElement = new DefinedFields({
      id,
      elementType: "component",
      label,
      position: state.position(node.coords.a, node.coords.b),
      labelOffset: node.labelOffset,
      decorators: Object.keys(decorators).length ? decorators : undefined,
      color: node.color,
    }).fields as ComponentElement;
    state.addElement(component);
    if (node.urlRef) this.#addUrlRef(node.urlRef);
    state.register(node.name, label, id);
    return true;
  }

  readNote(line: string, after: string): void {
    const state = this.#state;
    const split = new DslLine(after).splitAtCoords();
    if (!split) return state.failed(line);
    const { color } = new SuffixReader(NOTE_SUFFIXES, state.report).read(split.suffix);
    state.reportMisplacedSuffix(
      new DslLine(split.name).splitTrailingGroups({ color: true, height: false }).groups,
      "before the coordinates is read as part of the text",
      "write it after them",
    );
    const textPart = state.readText(new DslText(split.name).readLineBreaks());
    const note: NoteElement = new DefinedFields({
      id: state.ids.alloc("note", textPart || "note"),
      elementType: "note",
      label: textPart,
      position: state.position(split.coords.a, split.coords.b),
      color,
    }).fields as NoteElement;
    state.addElement(note);
  }

  readEvolve(line: string, after: string): void {
    const state = this.#state;
    const notes: Finding[] = [];
    const note: Report = (code, message) => notes.push({ code, message });
    const evolve = new StatementParts(note).evolve(after);
    if (!evolve) return state.failed(line);
    this.#pendingEvolve.push({
      ...evolve,
      target: state.clamp(evolve.target, note),
      notes,
      raw: line,
      lineNo: state.lineNo,
      text: state.currentLine,
    });
  }

  /** `annotation N <position> [(color …)] <text>`; the position is a tuple or a tuple list. */
  readAnnotation(line: string, after: string): void {
    const state = this.#state;
    const numMatch = /^\s*(\d+)/.exec(after);
    const number = numMatch ? Number(numMatch[1]) : ++this.#annotationCounter;
    if (!Number.isSafeInteger(number)) return state.failed(line);
    const found = new DslLine(after.replace(/^\s*\d+\s*/, "")).parsePositions();
    if (!found) {
      const message = "Annotation has no position: not drawn; add [visibility, maturity]";
      return state.keep(line, "annotation-position-missing", message);
    }
    if (!found.tuples.length) return state.failed(line);
    state.reportUnreadableNumbers(found.unreadable);
    state.reportTextBefore(found.before);
    const { color, rest } = new DslLine(found.after).splitLeadingColor();
    state.reportMisplacedSuffix(
      new DslLine(rest).splitTrailingGroups({ color: true, height: false }).groups,
      "after the annotation text is read as part of the text",
      "write it directly after the position",
    );
    const text = state.readText(new DslText(rest.trim()).readLineBreaks());
    const positions: Coordinate[] = found.tuples.map((t) => state.position(t.a, t.b));
    const annotation: AnnotationElement = {
      id: state.ids.alloc("anno", String(number)),
      elementType: "annotation",
      label: text,
      position: positions[0]!,
      number,
      positions,
      text,
      ...(color ? { color } : {}),
    };
    state.addElement(annotation);
  }

  /** Project extension (freeform drawing): `line [[v,e], [v,e], …] (closed) (dashed) (color x)`. */
  readDrawing(line: string, after: string): void {
    const state = this.#state;
    const list = new DslLine(after).parseMultiCoords();
    if (!list || list.tuples.length < 2) return state.failed(line);
    state.reportUnreadableNumbers(list.unreadable);
    state.reportTextBefore(list.before);
    const suffix = new SuffixReader(DRAWING_SUFFIXES, state.report).read(list.after);
    const points = list.tuples.map((t) => state.position(t.a, t.b));
    const drawing: DrawingElement = {
      id: state.ids.alloc("draw", "line"),
      elementType: "drawing",
      label: "",
      position: points[0]!,
      points,
      ...(suffix.closed ? { closed: true } : {}),
      ...(suffix.strokeStyle ? { strokeStyle: suffix.strokeStyle } : {}),
      ...(suffix.color ? { color: suffix.color } : {}),
    };
    state.addElement(drawing);
  }

  /** Canonical OWM form: `<kind> [vis1, mat1, vis2, mat2]` (two corners, normalized). */
  readAttitude(line: string, after: string, kind: string): void {
    const state = this.#state;
    const split = new DslLine(after).splitAtCoords4();
    if (!split) return state.failed(line);
    state.reportTextBefore(split.before);
    const { color } = new SuffixReader(ATTITUDE_SUFFIXES, state.report).read(split.after);
    const { a, b, c, d } = split.coords;
    const corners = [state.clamp(a), state.clamp(b), state.clamp(c), state.clamp(d)] as const;
    state.addElement(StatementParts.attitude(state.ids, kind as AttitudeKind, corners, color));
  }

  /** OWM: `url Name [https://…]` — definition, referenced via `url(Name)` on elements. */
  readUrlDefinition(line: string, after: string): void {
    const state = this.#state;
    const definition = new DslLine(after).readUrlDefinition();
    if (!definition) return state.failed(line);
    this.#urlDefinitions.push({ ...definition, lineNo: state.lineNo, text: state.currentLine });
    const span = UrlReferences.addressSpan(state.currentRawLine, line, definition.address);
    if (span) this.#urlAddresses.push({ ...definition, line: state.lineNo, ...span });
  }

  /**
   * Legacy OWM: `buy <Name>` (method on an existing component) or `buy <Name> [vis, mat]` (create a
   * component with a method).
   */
  readMethod(line: string, after: string, kw: string): void {
    const state = this.#state;
    if (this.pushComponent(after, kw)) return;
    if (!after) {
      return state.keep(line, "method-name-missing", `${kw}: needs a component name; not used`);
    }
    this.#pendingMethod.push({
      name: after,
      method: kw as Method,
      raw: line,
      lineNo: state.lineNo,
      text: state.currentLine,
    });
  }

  readAccelerator(line: string, after: string, kw: string): void {
    const state = this.#state;
    const node = new StatementParts(state.report).node(after, ACCELERATOR_SUFFIXES);
    if (!node) return state.failed(line);
    const label = state.nameElement(node.name, "accelerator");
    const id = state.ids.alloc("accel", label);
    const accelerator: AcceleratorElement = {
      id,
      elementType: "accelerator",
      direction: kw === "deaccelerator" ? "deaccelerate" : "accelerate",
      label,
      position: state.position(node.coords.a, node.coords.b),
      ...(node.color ? { color: node.color } : {}),
    };
    state.addElement(accelerator);
    state.register(node.name, label, id);
  }

  readSubmap(line: string, after: string): void {
    const state = this.#state;
    const node = new StatementParts(state.report).node(after, SUBMAP_SUFFIXES);
    if (!node) return state.failed(line);
    const label = state.nameElement(node.name, "submap");
    const id = state.ids.alloc("submap", label);
    const submap: SubmapElement = {
      id,
      elementType: "submap",
      label,
      position: state.position(node.coords.a, node.coords.b),
      ...(node.color ? { color: node.color } : {}),
    };
    state.addElement(submap);
    if (node.urlRef) this.#addUrlRef(node.urlRef);
    state.register(node.name, label, id);
  }
}

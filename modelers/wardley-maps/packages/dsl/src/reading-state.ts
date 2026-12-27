import type { Coordinate, MapElement } from "@miragon/wardley-schema-model";
import { ParseFinding, type ParseDiagnostic, type ParseDiagnosticCode } from "./diagnostics.js";
import { IdAllocator } from "./id-allocator.js";
import { DslText, UniqueNames } from "./names.js";
import type { PassthroughEntry, ReportAt, UrlDefinition } from "./pending-statements.js";
import type { Report } from "./suffix-reader.js";
import type { UrlReferences } from "./url-references.js";

/**
 * What one parse has read so far and where it stands: the current line, the elements, the names
 * they claimed, the lines kept as written and the findings. The statement readers share it.
 */
export class ReadingState {
  readonly ids = new IdAllocator();
  readonly #diagnostics: ParseDiagnostic[] = [];
  readonly #namesInUse = new UniqueNames();
  /** The first element declared under a name wins it. */
  readonly #idBySourceName = new Map<string, string>();
  readonly #idByElementName = new Map<string, string>();
  readonly #elements: MapElement[] = [];
  readonly #passthrough: PassthroughEntry[] = [];
  readonly #declarationLineById = new Map<string, number>();
  #lineNo = 0;
  #currentLine = "";
  #currentRawLine = "";

  /** Goes on to the 1-based line `lineNo`, written as `raw`. */
  moveTo(lineNo: number, raw: string): void {
    this.#lineNo = lineNo;
    this.#currentLine = raw.trim();
    this.#currentRawLine = raw;
  }

  /** The 1-based number of the current line. */
  get lineNo(): number {
    return this.#lineNo;
  }

  /** The current line without the spaces around it, as findings quote it. */
  get currentLine(): string {
    return this.#currentLine;
  }

  /** The current line as written. */
  get currentRawLine(): string {
    return this.#currentRawLine;
  }

  get diagnostics(): readonly ParseDiagnostic[] {
    return this.#diagnostics;
  }

  get elements(): readonly MapElement[] {
    return this.#elements;
  }

  get passthrough(): readonly PassthroughEntry[] {
    return this.#passthrough;
  }

  addElement(element: MapElement, line = this.#lineNo): void {
    this.#elements.push(element);
    this.#declarationLineById.set(element.id, line);
  }

  replaceElement(index: number, element: MapElement): void {
    this.#elements[index] = element;
  }

  declarationLineOf(id: string): number | undefined {
    return this.#declarationLineById.get(id);
  }

  /** Writes the addresses of the url references into the elements they stand on. */
  resolveUrlReferences(
    references: UrlReferences,
    resolved: (element: MapElement, definition: UrlDefinition | undefined) => void,
  ): UrlDefinition[] {
    return references.resolve(this.#elements, resolved);
  }

  readonly report: Report = (code, message) => this.diag(code, message);
  readonly reportAt: ReportAt = (code, message, line, text) => this.diag(code, message, line, text);

  diag(
    code: ParseDiagnosticCode,
    message: string,
    atLine = this.#lineNo,
    text = this.#currentLine,
  ): void {
    this.#diagnostics.push({ line: atLine, message, text, code });
  }

  keepLine(statement: string, lineNo = this.#lineNo, source = this.#currentLine): void {
    this.#passthrough.push({ text: statement, isComment: false, lineNo, source });
  }

  keepComment(fragment: string): void {
    this.#passthrough.push({
      text: fragment,
      isComment: true,
      lineNo: this.#lineNo,
      source: this.#currentLine,
    });
  }

  keep(statement: string, code: ParseDiagnosticCode, message: string): void {
    this.keepLine(statement);
    this.diag(code, message);
  }

  /** For a line that looks like a known construct but cannot be parsed. */
  failed(line: string): void {
    this.keep(line, "line-unreadable", "Line not understood: kept as written");
  }

  // A reference binds to the name as written first, so `X 2` stays bound to an explicit "X 2" even
  // when a duplicate "X" was renamed to "X 2"; the serializer then writes that reference by the
  // element's new name, and the next parse binds it the same way.
  idOfName(name: string): string | undefined {
    return this.#idBySourceName.get(name) ?? this.#idByElementName.get(name);
  }

  register(sourceName: string, elementName: string, id: string): void {
    if (!this.#idBySourceName.has(sourceName)) this.#idBySourceName.set(sourceName, id);
    this.#idByElementName.set(new DslText(elementName).lineBreaksAsWritten(), id);
  }

  /** Every name an element was declared or is known under. */
  declaredNames(): Set<string> {
    return new Set([...this.#idBySourceName.keys(), ...this.#idByElementName.keys()]);
  }

  /** Clamps a normalized value to [0,1] — with a diagnostic instead of a later validation crash. */
  clamp(n: number, report = this.report): number {
    if (n < 0 || n > 1) {
      report("coordinate-clamped", `Coordinate ${n} is outside [0,1] and was clamped`);
    }
    return n < 0 ? 0 : n > 1 ? 1 : n;
  }

  position(visibility: number, evolution: number): Coordinate {
    return { visibility: this.clamp(visibility), evolution: this.clamp(evolution) };
  }

  reportUnreadableNumbers(texts: readonly string[]): void {
    for (const text of texts) {
      const { code, message } = ParseFinding.unreadableNumber(text);
      this.diag(code, message);
    }
  }

  reportTextBefore(before: string): void {
    if (!before) return;
    this.diag("text-before-ignored", `Ignored text before the coordinates: "${before}"`);
  }

  /** A suffix written in front of the coordinates is part of the name or text (OWM). */
  reportMisplacedSuffix(groups: readonly string[], where: string, fix: string): void {
    if (groups.length) this.diag("suffix-misplaced", `"${groups.join(" ")}" ${where}: ${fix}`);
  }

  /**
   * A text as the serializer writes it. Its comment markers are protected only by flow values
   * `+'…'` within the text itself; one that other parts of the line protected is escaped now,
   * not on the next parse.
   */
  readText(text: string, line = this.#lineNo, source = this.#currentLine): string {
    const written = new DslText(text).escapeCommentMarkers();
    if (written !== text) {
      this.diag(
        "comment-marker-escaped",
        `"${text}" read as "${written}", because "//" or "/*" there would start a comment once saved`,
        line,
        source,
      );
    }
    return written;
  }

  /**
   * Names an element the way the serializer writes it, so the next parse yields the same name.
   * Names are compared and claimed as written, with their line breaks as a literal `\n`; the
   * returned name has them as real line breaks.
   */
  nameElement(
    sourceName: string,
    elementType: string,
    atLine = this.#lineNo,
    atText = this.#currentLine,
  ): string {
    const base = new DslText(new DslText(sourceName).readLineBreaks()).writtenAsName(elementType);
    const name = this.#namesInUse.claim(base);
    const finding =
      name !== base && new DslText(sourceName).withoutOuterLineBreaks()
        ? ParseFinding.duplicateName(sourceName, name)
        : ParseFinding.renameDiagnostic(sourceName, name);
    if (finding) this.diag(finding.code, finding.message, atLine, atText);
    return new DslText(name).readLineBreaks();
  }
}

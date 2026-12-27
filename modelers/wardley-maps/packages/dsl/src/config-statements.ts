import { DEFAULT_MAP_TITLE, type MapConfig, type MapStyle } from "@miragon/wardley-schema-model";
import { ParseFinding, type ParseDiagnosticCode } from "./diagnostics.js";
import { DslNumber } from "./dsl-number.js";
import { DslLine } from "./lexer.js";
import type { UnusedConfigLine } from "./pending-statements.js";
import type { ReadingState } from "./reading-state.js";
import { NO_SUFFIXES, SuffixReader } from "./suffix-reader.js";

const KNOWN_STYLES: ReadonlySet<string> = new Set(["wardley", "handwritten", "colour", "dark"]);

/**
 * The statements of the map's config (`title`, `style`, `size`, `evolution`, `y-axis`,
 * `annotations`), the config they make and the lines each keyword was read from.
 */
export class ConfigStatements {
  readonly #state: ReadingState;
  #config: MapConfig = { title: DEFAULT_MAP_TITLE };
  readonly #lineThatSetConfig = new Map<string, number>();
  readonly #configLinesByKeyword = new Map<string, number[]>();
  readonly #unusedConfigLines: UnusedConfigLine[] = [];

  constructor(state: ReadingState) {
    this.#state = state;
  }

  get config(): MapConfig {
    return this.#config;
  }

  /** The lines each config keyword was read from, in source order. */
  get linesByKeyword(): ReadonlyMap<string, readonly number[]> {
    return this.#configLinesByKeyword;
  }

  get unusedLines(): readonly UnusedConfigLine[] {
    return this.#unusedConfigLines;
  }

  /** Reads a statement of the map's config; false for any other. */
  read(kw: string, line: string, after: string): boolean {
    switch (kw) {
      case "title":
        this.#setConfig("title", { ...this.#config, title: this.#state.readText(after) });
        return true;
      case "style":
        this.#readStyle(line, after);
        return true;
      case "size":
        this.#readSize(line, after);
        return true;
      case "evolution":
        this.#readEvolution(line, after);
        return true;
      case "y-axis":
        this.#readYAxis(line, after);
        return true;
      case "annotations":
        this.#readAnnotationsBox(line, after);
        return true;
      default:
        return false;
    }
  }

  #setConfig(keyword: string, update: MapConfig): void {
    const state = this.#state;
    const earlier = this.#lineThatSetConfig.get(keyword);
    if (earlier !== undefined) {
      state.diag("config-repeated", `Repeated "${keyword}": replaces the one on line ${earlier}`);
    }
    this.#lineThatSetConfig.set(keyword, state.lineNo);
    const configLines = this.#configLinesByKeyword.get(keyword) ?? [];
    configLines.push(state.lineNo);
    this.#configLinesByKeyword.set(keyword, configLines);
    this.#config = update;
  }

  #keepUnusedConfigLine(
    keyword: "evolution" | "y-axis",
    statement: string,
    code: ParseDiagnosticCode,
    reason: string,
  ): void {
    const state = this.#state;
    this.#unusedConfigLines.push({
      keyword,
      code,
      reason,
      index: state.passthrough.length,
      line: state.lineNo,
      text: state.currentLine,
    });
    state.keepLine(statement);
  }

  #readStyle(line: string, after: string): void {
    const style = after.toLowerCase();
    if (KNOWN_STYLES.has(style)) {
      this.#setConfig("style", { ...this.#config, style: style as MapStyle });
    } else this.#state.failed(line);
  }

  #readSize(line: string, after: string): void {
    const state = this.#state;
    const split = new DslLine(after).splitAtCoords();
    const coords = split?.coords;
    const readable = [coords?.a, coords?.b].every(
      (value) => value !== undefined && new DslNumber(value).isRoundTrippable(),
    );
    if (!coords || !readable) return state.failed(line);
    state.reportTextBefore(split.name);
    new SuffixReader(NO_SUFFIXES, state.report).read(split.suffix);
    this.#setConfig("size", { ...this.#config, size: { width: coords.a, height: coords.b } });
    // The written size is kept as is (lossless round-trip); the findings only explain how it is drawn.
    const problem = ParseFinding.sizeOutsideLimits(coords.a, coords.b);
    if (problem) state.diag(problem.code, problem.message);
    if (!Number.isInteger(coords.a) || !Number.isInteger(coords.b)) {
      state.diag(
        "size-not-whole-pixels",
        `Map size ${coords.a}×${coords.b} is not in whole pixels: OWM only reads whole-pixel sizes`,
      );
    }
  }

  #readEvolution(line: string, after: string): void {
    // Exactly four positions (the serializer always writes four). Do NOT filter out
    // empty segments, otherwise an empty stage label is lost (the whole line would fall
    // out of the 4-slot grid and land in rawPassthrough -> axis snaps back to default).
    const parts = after.split("->").map((s) => s.trim());
    if (parts.length === 4) {
      const [first, second, third, fourth] = parts.map((part) => this.#state.readText(part));
      const evolutionLabels = [first!, second!, third!, fourth!] as const;
      this.#setConfig("evolution", { ...this.#config, evolutionLabels });
    } else {
      const reason = `Evolution needs exactly four stages, found ${parts.length}`;
      this.#keepUnusedConfigLine("evolution", line, "evolution-stages-unreadable", reason);
    }
  }

  /** `y-axis Label->BottomLabel->TopLabel` — keeps the end labels losslessly too. */
  #readYAxis(line: string, after: string): void {
    const written = after.split("->").map((s) => s.trim());
    const [label, bottom, top] = written.filter(Boolean).map((part) => this.#state.readText(part));
    if (!label) {
      const reason = "y-axis has no label";
      return this.#keepUnusedConfigLine("y-axis", line, "y-axis-label-missing", reason);
    }
    const { yAxisEndLabels: _replaced, ...otherConfig } = this.#config;
    const ends = bottom && top ? ([bottom, top] as const) : undefined;
    this.#setConfig("y-axis", {
      ...otherConfig,
      yAxisLabel: label,
      ...(ends ? { yAxisEndLabels: ends } : {}),
    });
    if (written.length !== 1 && !(written.length === 3 && written.every(Boolean))) {
      const { code, message } = ParseFinding.yAxisLabelsUnreadable([label, ...(ends ?? [])]);
      this.#state.diag(code, message);
    }
  }

  #readAnnotationsBox(line: string, after: string): void {
    const state = this.#state;
    const split = new DslLine(after).splitAtCoords();
    if (!split) {
      return state.keep(
        line,
        "annotations-box-position-missing",
        "Annotations box has no position: not used; add [visibility, maturity]",
      );
    }
    state.reportTextBefore(split.name);
    new SuffixReader(NO_SUFFIXES, state.report).read(split.suffix);
    const annotationsBoxPosition = state.position(split.coords.a, split.coords.b);
    this.#setConfig("annotations", { ...this.#config, annotationsBoxPosition });
  }
}

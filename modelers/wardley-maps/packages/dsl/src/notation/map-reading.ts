import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { parseDSLWithDiagnostics, type ParseResult } from "../parser.js";
import { DEFAULT_EVOLUTION_LABELS, evolutionStage } from "@miragon/wardley-schema-model";

/**
 * A map's `.wmap` text, read once: what the parser could not read, and what a reader sees on the
 * map (its anchors, its components by evolution stage, its dependencies).
 */
export class MapReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseDSLWithDiagnostics(text);
  }

  /** The parser keeps every line it cannot read, so each finding is a warning. */
  findings(): Finding[] {
    return this.#parsed.diagnostics.map(({ code, line, message, text }) => ({
      code,
      severity: "warning",
      line,
      message,
      text,
    }));
  }

  anchors(): string[] {
    return this.#parsed.map.elements
      .filter((element) => element.elementType === "anchor")
      .map((anchor) => anchor.label);
  }

  /** Each evolution stage that holds components, with their names, from genesis to commodity. */
  stages(): string[] {
    const { config, elements } = this.#parsed.map;
    const labels = config.evolutionLabels ?? DEFAULT_EVOLUTION_LABELS;
    const components = elements.filter((element) => element.elementType === "component");
    return labels.flatMap((label, stage) => {
      const names = components
        .filter(
          (component) =>
            evolutionStage(component.position.evolution, config.stageBoundaries) === stage,
        )
        .map((component) => component.label);
      return names.length > 0 ? [`${label}: ${names.join(", ")}`] : [];
    });
  }

  dependencies(): string[] {
    const { elements, edges } = this.#parsed.map;
    const labelOf = new Map(elements.map((element) => [element.id, element.label]));
    return edges
      .filter((edge) => edge.edgeType === "dependency")
      .map((edge) => `${labelOf.get(edge.from) ?? edge.from} → ${labelOf.get(edge.to) ?? edge.to}`);
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Anchors", lines: this.anchors() },
      { title: "Components by evolution", lines: this.stages() },
      { title: "Dependencies", lines: this.dependencies() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }
}

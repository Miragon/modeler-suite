import { ModelOutline } from "@miragon/modeler-api";
import type { DiagramElement, ValueChainDocument } from "../types.js";

/** What a reader sees: the steps left to right with their sub-steps, the org units with theirs. */
export class ChainReading {
  constructor(private readonly document: ValueChainDocument) {}

  /** The top steps, left to right, with their sub-steps; one only a cycle reaches is one too. */
  steps(): string[] {
    const { elements, connections } = this.document;
    const hierarchy = connections.filter((connection) => connection.connectionType === "hierarchy");
    const byId = new Map(elements.map((element) => [element.id, element]));
    const subStepsOf = (id: string) =>
      ChainReading.#leftToRight(
        hierarchy
          .filter((connection) => connection.source === id)
          .flatMap((connection) => byId.get(connection.target) ?? []),
      );
    const listed = new Set<string>();
    const describe = (step: DiagramElement, topLevel: boolean): string => {
      listed.add(step.id);
      const subSteps = subStepsOf(step.id)
        .filter((subStep) => !listed.has(subStep.id))
        .map((subStep) => describe(subStep, false));
      if (subSteps.length === 0) return step.name;
      const joined = subSteps.join(", ");
      return topLevel ? `${step.name}: ${joined}` : `${step.name} (${joined})`;
    };
    const steps = ChainReading.#leftToRight(elements).filter(
      (element) => element.elementType === "step",
    );
    const topLevel = steps.filter(
      (step) => !hierarchy.some((connection) => connection.target === step.id),
    );
    const lines = topLevel.map((step) => describe(step, true));
    for (const step of steps) {
      if (!listed.has(step.id)) lines.push(describe(step, true));
    }
    return lines;
  }

  organizationalUnits(): string[] {
    const { elements, connections } = this.document;
    const byId = new Map(elements.map((element) => [element.id, element]));
    return ChainReading.#leftToRight(
      elements.filter((element) => element.elementType === "orgUnit"),
    ).map((unit) => {
      const assigned = connections
        .filter((connection) => connection.connectionType === "assignment")
        .flatMap((connection) =>
          connection.source === unit.id
            ? [connection.target]
            : connection.target === unit.id
              ? [connection.source]
              : [],
        )
        .flatMap((id) => byId.get(id) ?? []);
      const steps = ChainReading.#leftToRight(assigned).map((step) => step.name);
      return steps.length > 0 ? `${unit.name}: ${steps.join(", ")}` : unit.name;
    });
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Steps along the chain", lines: this.steps() },
      { title: "Organizational units", lines: this.organizationalUnits() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }

  static #leftToRight(elements: readonly DiagramElement[]): DiagramElement[] {
    return [...elements].sort(
      (left, right) => left.bounds.x - right.bounds.x || left.bounds.y - right.bounds.y,
    );
  }
}

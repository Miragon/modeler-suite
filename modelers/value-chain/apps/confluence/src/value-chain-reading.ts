import { ModelOutline } from "@miragon/modeler-confluence/server";
import {
  documentIssues,
  loadDocument,
  type DiagramElement,
  type ValueChainDocument,
} from "@miragon/value-chain-schema-model";

/**
 * A value chain's `.vc` text (JSON), read once: what the schema refuses, and what a reader sees in
 * the diagram (the steps along the chain, left to right, with their sub-steps, and the
 * organizational units with the steps assigned to them).
 */
export class ValueChainReading {
  readonly #findings: string[];
  readonly #document: ValueChainDocument | undefined;

  constructor(text: string) {
    let data: unknown;
    try {
      data = text.trim() === "" ? undefined : JSON.parse(text);
    } catch (error) {
      this.#findings = [`(root): ${String(error)}`];
      this.#document = undefined;
      return;
    }
    const issues = data === undefined ? [] : documentIssues(data);
    this.#findings = issues.map((issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`);
    this.#document = data !== undefined && issues.length === 0 ? loadDocument(data) : undefined;
  }

  findings(): string[] {
    return this.#findings;
  }

  /**
   * The steps no other step is superior to, left to right, each with its sub-steps at every depth.
   * A step reached only through a cycle of sub-steps is listed at the top as well, so none is lost.
   */
  steps(): string[] {
    if (!this.#document) return [];
    const { elements, connections } = this.#document;
    const hierarchy = connections.filter((connection) => connection.connectionType === "hierarchy");
    const byId = new Map(elements.map((element) => [element.id, element]));
    const subStepsOf = (id: string) =>
      ValueChainReading.#leftToRight(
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
    const steps = ValueChainReading.#leftToRight(elements).filter(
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
    if (!this.#document) return [];
    const { elements, connections } = this.#document;
    const byId = new Map(elements.map((element) => [element.id, element]));
    return ValueChainReading.#leftToRight(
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
      const steps = ValueChainReading.#leftToRight(assigned).map((step) => step.name);
      return steps.length > 0 ? `${unit.name}: ${steps.join(", ")}` : unit.name;
    });
  }

  static #leftToRight(elements: readonly DiagramElement[]): DiagramElement[] {
    return [...elements].sort(
      (left, right) => left.bounds.x - right.bounds.x || left.bounds.y - right.bounds.y,
    );
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Steps along the chain", lines: this.steps() },
      { title: "Organizational units", lines: this.organizationalUnits() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }
}

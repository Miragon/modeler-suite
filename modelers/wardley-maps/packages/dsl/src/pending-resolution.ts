import type { ComponentElement, MapElement, Movement } from "@miragon/wardley-schema-model";
import { DefinedFields } from "./defined-fields.js";
import { ParseFinding } from "./diagnostics.js";
import { DslText } from "./names.js";
import type { PendingEvolve, PendingMethod, PendingPipeline } from "./pending-statements.js";
import { PipelineStatement } from "./pipeline-statement.js";
import type { ReadingState } from "./reading-state.js";
import { StatementParts } from "./statement-parts.js";

/** The statements of a map that wait for the whole map before they apply. */
export interface PendingStatements {
  readonly pipelines: readonly PendingPipeline[];
  readonly evolves: readonly PendingEvolve[];
  readonly methods: readonly PendingMethod[];
}

/**
 * Applies the statements that refer to other elements by name once every element is read:
 * pipelines with their children, `evolve` lines and legacy `buy <Name>` lines. Records the lines
 * each of them was read from.
 */
export class PendingResolution {
  readonly #state: ReadingState;
  readonly #pending: PendingStatements;
  readonly #evolveLinesById = new Map<string, number[]>();
  readonly #methodLinesById = new Map<string, number[]>();
  readonly #pipelineIds = new Map<PendingPipeline, string>();
  readonly #rangeFromChildren = new Set<string>();

  constructor(state: ReadingState, pending: PendingStatements) {
    this.#state = state;
    this.#pending = pending;
  }

  /** The `evolve` lines of each component, by id. */
  get evolveLinesById(): ReadonlyMap<string, readonly number[]> {
    return this.#evolveLinesById;
  }

  /** The legacy `buy <Name>` lines of each component, by id. */
  get methodLinesById(): ReadonlyMap<string, readonly number[]> {
    return this.#methodLinesById;
  }

  get pipelineIds(): ReadonlyMap<PendingPipeline, string> {
    return this.#pipelineIds;
  }

  /** Pipelines written without a range: their children span it. */
  get rangeFromChildren(): ReadonlySet<string> {
    return this.#rangeFromChildren;
  }

  resolve(): void {
    // BEFORE evolve/method so that evolve/buy can reference block children.
    this.#resolvePipelines();
    const indexById = new Map(this.#state.elements.map((el, index) => [el.id, index]));
    this.#resolveEvolves(indexById);
    this.#resolveMethods(indexById);
  }

  /**
   * A pipeline pairs with the component written under its name: it takes that component's height,
   * as the serializer assumes when it leaves out `(y …)`. Block children are not such components.
   */
  #resolvePipelines(): void {
    const state = this.#state;
    const componentByName = new Map<string, MapElement>();
    for (const el of state.elements) {
      if (el.elementType === "component")
        componentByName.set(new DslText(el.label).lineBreaksAsWritten(), el);
    }
    for (const p of this.#pending.pipelines) {
      const label = new DslText(new DslText(p.name).readLineBreaks()).writtenAsName("pipeline");
      const component = componentByName.get(label);
      const writtenRange = new PipelineStatement(p).range();
      if (!writtenRange) {
        state.keepLine(p.raw, p.lineNo, p.text);
        // OWM reads `pipeline X` next to `component X` as a pipeline that is not drawn.
        if (!component) {
          state.diag(
            "pipeline-range-missing",
            `Pipeline "${p.name}" has no range: not drawn; add [start, end] or child components`,
            p.lineNo,
            p.text,
          );
        }
        continue;
      }
      for (const { code, message } of p.notes) state.diag(code, message, p.lineNo, p.text);
      const renamed = ParseFinding.renameDiagnostic(p.name, label);
      if (renamed) state.diag(renamed.code, renamed.message, p.lineNo, p.text);
      const range = PipelineStatement.widenEmptyRange(writtenRange);
      const widened = range.start !== writtenRange.start || range.end !== writtenRange.end;
      if (widened && !writtenRange.fromChildren) {
        state.diag(
          "pipeline-range-empty",
          `Pipeline "${p.name}" range is empty or reversed: changed to [${range.start}, ${range.end}]`,
          p.lineNo,
          p.text,
        );
      }
      const visibility = p.visibility ?? component?.position.visibility ?? 0.5;
      const pipelineLabel = new DslText(label).readLineBreaks();
      const id = state.ids.alloc("pipeline", pipelineLabel);
      this.#pipelineIds.set(p, id);
      if (writtenRange.fromChildren) this.#rangeFromChildren.add(id);
      // Standalone pipelines (no same-named component) are edge endpoints themselves; an element
      // with that name still wins.
      if (state.idOfName(p.name) === undefined && state.idOfName(label) === undefined) {
        state.register(p.name, label, id);
      }
      const childNames = p.children.map((child) =>
        state.nameElement(child.name, "component", child.lineNo, child.text),
      );
      const { pipeline, children } = new PipelineStatement({ ...p, name: pipelineLabel }).elements(
        { id, visibility, range },
        state.ids,
        childNames,
      );
      state.addElement(pipeline, p.lineNo);
      children.forEach((child, index) => {
        state.addElement(child, p.children[index]!.lineNo);
        state.register(p.children[index]!.name, child.label, child.id);
      });
    }
  }

  #componentIndex(name: string, indexById: ReadonlyMap<string, number>): number {
    const index = indexById.get(this.#state.idOfName(name) ?? "");
    return index !== undefined && this.#state.elements[index]!.elementType === "component"
      ? index
      : -1;
  }

  #resolveEvolves(indexById: ReadonlyMap<string, number>): void {
    const state = this.#state;
    const evolveLineOf = new Map<string, number>();
    for (const ev of this.#pending.evolves) {
      const index = this.#componentIndex(ev.name, indexById);
      if (index < 0) {
        state.keepLine(ev.raw, ev.lineNo, ev.text);
        const misplaced = StatementParts.splitMisplacedEvolveSuffix(ev.name);
        const hint =
          misplaced && this.#componentIndex(misplaced.name, indexById) >= 0
            ? ParseFinding.misplacedEvolveSuffixHint(misplaced)
            : "";
        const message = `evolve: component "${ev.name}" not found${hint}`;
        state.diag("evolve-component-not-found", message, ev.lineNo, ev.text);
        continue;
      }
      for (const { code, message } of ev.notes) state.diag(code, message, ev.lineNo, ev.text);
      const component = state.elements[index] as ComponentElement;
      const earlier = evolveLineOf.get(component.id);
      if (earlier !== undefined) {
        const message = `Repeated evolve for "${ev.name}": replaces the one on line ${earlier}`;
        state.diag("evolve-repeated", message, ev.lineNo, ev.text);
      }
      evolveLineOf.set(component.id, ev.lineNo);
      const evolveLines = this.#evolveLinesById.get(component.id) ?? [];
      evolveLines.push(ev.lineNo);
      this.#evolveLinesById.set(component.id, evolveLines);
      const movement = new DefinedFields({
        targetEvolution: ev.target,
        newLabel:
          ev.newLabel &&
          state.readText(new DslText(ev.newLabel).readLineBreaks(), ev.lineNo, ev.text),
        method: ev.method,
        labelOffset: ev.labelOffset,
      }).fields as Movement;
      state.replaceElement(index, { ...component, movement });
    }
  }

  /** Legacy standalone methods (`buy <name>`). */
  #resolveMethods(indexById: ReadonlyMap<string, number>): void {
    const state = this.#state;
    for (const pm of this.#pending.methods) {
      const index = this.#componentIndex(pm.name, indexById);
      if (index < 0) {
        state.keepLine(pm.raw, pm.lineNo, pm.text);
        const message = `${pm.method}: component "${pm.name}" not found`;
        state.diag("method-component-not-found", message, pm.lineNo, pm.text);
        continue;
      }
      const el = state.elements[index] as ComponentElement;
      const replaced = el.decorators?.method;
      if (replaced && replaced !== pm.method) {
        const message = `${pm.method}: replaces the method "${replaced}" of "${pm.name}"`;
        state.diag("method-replaced", message, pm.lineNo, pm.text);
      }
      state.replaceElement(index, { ...el, decorators: { ...el.decorators, method: pm.method } });
      const methodLines = this.#methodLinesById.get(el.id) ?? [];
      methodLines.push(pm.lineNo);
      this.#methodLinesById.set(el.id, methodLines);
    }
  }
}

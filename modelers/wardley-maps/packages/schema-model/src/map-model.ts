import type {
  ComponentDecorators,
  ComponentElement,
  MapElement,
  Method,
  Movement,
  PipelineElement,
  WardleyMap,
} from "./types.js";

export interface EvolveOptions {
  readonly newLabel?: string;
  readonly method?: Method;
}

type MaybeUndefined<T> = { readonly [Key in keyof T]?: T[Key] | undefined };

/**
 * A Wardley map with what it can do: find an element and make a changed map. The data stays the
 * read-only `WardleyMap` that files, the DSL and diagram-js read (`document`); every change returns
 * a new `MapModel`.
 */
export class MapModel {
  private constructor(readonly document: WardleyMap) {}

  static of(document: WardleyMap): MapModel {
    return new MapModel(document);
  }

  element(id: string): MapElement | undefined {
    return this.document.elements.find((element) => element.id === id);
  }

  /** The map with the component moving forward to `targetEvolution`, never back (the canon). */
  withEvolution(
    componentId: string,
    targetEvolution: number,
    options: EvolveOptions = {},
  ): MapModel {
    if (targetEvolution < 0 || targetEvolution > 1) {
      throw new Error(`targetEvolution must be in [0,1], was ${targetEvolution}.`);
    }
    return this.#withElement(componentId, (element) => {
      const component = MapModel.#requireComponent(element, "evolve");
      if (targetEvolution <= component.position.evolution) {
        throw new Error(
          `targetEvolution (${targetEvolution}) must lie right of the current evolution ` +
            `(${component.position.evolution}).`,
        );
      }
      const movement = MapModel.#withoutUndefined<Movement>({
        targetEvolution,
        newLabel: options.newLabel,
        method: options.method,
      });
      return { ...component, movement };
    });
  }

  /** The map without the component's movement; any other element stays as it is. */
  withoutMovement(componentId: string): MapModel {
    return this.#withElement(componentId, (element) => {
      if (element.elementType !== "component") return element;
      const { movement: _removed, ...rest } = element;
      return rest;
    });
  }

  /** The map with the component's sourcing method build, buy or outsource, or none (`undefined`). */
  withMethod(componentId: string, method: Method | undefined): MapModel {
    return this.#withElement(componentId, (element) => {
      const component = MapModel.#requireComponent(element, "withMethod");
      return MapModel.#withDecorators(component, { ...component.decorators, method });
    });
  }

  /** The map with the component's inertia flag set to `value`, or toggled when it is omitted. */
  withInertia(componentId: string, value?: boolean): MapModel {
    return this.#withElement(componentId, (element) => {
      const component = MapModel.#requireComponent(element, "inertia");
      const inertia = (value ?? !component.decorators?.inertia) ? true : undefined;
      return MapModel.#withDecorators(component, { ...component.decorators, inertia });
    });
  }

  /** The map with the pipeline spanning `[start, end]`: both in [0,1], end right of start. */
  withPipelineRange(pipelineId: string, start: number, end: number): MapModel {
    if (start < 0 || end > 1 || end <= start) {
      throw new Error(`Invalid pipeline range [${start}, ${end}].`);
    }
    return this.#withElement(pipelineId, (element) => ({
      ...MapModel.#requirePipeline(element, "withPipelineRange"),
      evolutionStart: start,
      evolutionEnd: end,
    }));
  }

  /**
   * The map with the component in the pipeline: it sits on the pipeline (its visibility) and the
   * pipeline lists it among its children.
   */
  withComponentInPipeline(componentId: string, pipelineId: string): MapModel {
    const pipeline = this.element(pipelineId);
    if (pipeline?.elementType !== "pipeline") {
      throw new Error(`"${pipelineId}" is not a pipeline.`);
    }
    return this.#withElement(componentId, (element) => {
      const component = MapModel.#requireComponent(element, "withComponentInPipeline");
      return {
        ...component,
        pipelineId,
        position: { ...component.position, visibility: pipeline.position.visibility },
      };
    }).#withElement(pipelineId, (element) =>
      element.elementType === "pipeline" && !element.childIds.includes(componentId)
        ? { ...element, childIds: [...element.childIds, componentId] }
        : element,
    );
  }

  /** The map with the component out of its pipeline, which no longer lists it; else unchanged. */
  withComponentOutOfPipeline(componentId: string): MapModel {
    const component = this.element(componentId);
    if (component?.elementType !== "component" || !component.pipelineId) return this;
    const { pipelineId, ...outside } = component;
    return this.#withElement(componentId, () => outside).#withElement(pipelineId, (element) =>
      element.elementType === "pipeline"
        ? { ...element, childIds: element.childIds.filter((id) => id !== componentId) }
        : element,
    );
  }

  /** The map with the pipeline's range taken from the evolution of its members (OWM v2). */
  withPipelineRangeOfMembers(pipelineId: string): MapModel {
    return this.#withElement(pipelineId, (element) => {
      const pipeline = MapModel.#requirePipeline(element, "withPipelineRangeOfMembers");
      const evolutions = pipeline.childIds
        .map((id) => this.element(id))
        .filter((member) => member?.elementType === "component")
        .map((member) => member!.position.evolution);
      if (evolutions.length === 0) return pipeline;
      const start = Math.min(...evolutions);
      const end = Math.max(...evolutions);
      return {
        ...pipeline,
        evolutionStart: start,
        evolutionEnd: end > start ? end : Math.min(1, start + 0.05),
        position: { ...pipeline.position, evolution: (start + end) / 2 },
      };
    });
  }

  /** The fields without the ones whose value is `undefined` (exactOptionalPropertyTypes). */
  static #withoutUndefined<T extends object>(fields: MaybeUndefined<T>): T {
    return Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined),
    ) as T;
  }

  static #withDecorators(
    component: ComponentElement,
    decorators: MaybeUndefined<ComponentDecorators>,
  ): ComponentElement {
    const kept = MapModel.#withoutUndefined<ComponentDecorators>(decorators);
    if (Object.keys(kept).length > 0) return { ...component, decorators: kept };
    const { decorators: _removed, ...rest } = component;
    return rest;
  }

  static #requireComponent(element: MapElement, change: string): ComponentElement {
    if (element.elementType !== "component") {
      throw new Error(
        `${change} only applies to components; "${element.id}" is ${element.elementType}.`,
      );
    }
    return element;
  }

  static #requirePipeline(element: MapElement, change: string): PipelineElement {
    if (element.elementType !== "pipeline") {
      throw new Error(
        `${change} only applies to pipelines; "${element.id}" is ${element.elementType}.`,
      );
    }
    return element;
  }

  #withElement(id: string, change: (element: MapElement) => MapElement): MapModel {
    if (!this.element(id)) throw new Error(`Element "${id}" not found.`);
    const elements = this.document.elements.map((element) =>
      element.id === id ? change(element) : element,
    );
    return new MapModel({ ...this.document, elements });
  }
}

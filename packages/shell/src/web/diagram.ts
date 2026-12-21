import type { DiagramEventListener, EventBusLike, InjectorLike } from "../diagram-js/index.js";

/* The diagram-js services the web app reads, typed structurally like those of ./diagram-js. */

interface DiagramElementLike {
  readonly id: string;
  readonly businessObject?: unknown;
}

interface ElementRegistryLike {
  getAll(): DiagramElementLike[];
  get(id: string): DiagramElementLike | undefined;
}

interface SelectionLike {
  get(): DiagramElementLike[];
  select(elements: DiagramElementLike | DiagramElementLike[] | null): void;
}

interface ScrollingCanvasLike {
  scrollToElement(element: DiagramElementLike): void;
}

interface CommandStackLike {
  canUndo(): boolean;
}

/** What the web app asks the diagram about its elements, its selection and its history. */
export class DiagramParts {
  readonly #diagram: InjectorLike;

  constructor(diagram: InjectorLike) {
    this.#diagram = diagram;
  }

  get #registry(): ElementRegistryLike {
    return this.#diagram.get<ElementRegistryLike>("elementRegistry");
  }

  get #selection(): SelectionLike {
    return this.#diagram.get<SelectionLike>("selection");
  }

  get #eventBus(): EventBusLike {
    return this.#diagram.get<EventBusLike>("eventBus");
  }

  on(event: string, listener: DiagramEventListener): void {
    this.#eventBus.on(event, listener);
  }

  off(event: string, listener: DiagramEventListener): void {
    this.#eventBus.off(event, listener);
  }

  has(elementId: string): boolean {
    return this.#registry.get(elementId) !== undefined;
  }

  canUndo(): boolean {
    return this.#diagram.get<CommandStackLike>("commandStack").canUndo();
  }

  /** Selects the element and scrolls it into view, while the diagram still has it. */
  reveal(elementId: string): void {
    const element = this.#registry.get(elementId);
    if (!element) return;
    this.#selection.select(element);
    this.#diagram.get<ScrollingCanvasLike>("canvas").scrollToElement(element);
  }

  /** Every element on the canvas and its business object: an import that got going replaces one. */
  identity(): readonly unknown[] {
    return this.#registry.getAll().flatMap((element) => [element, element.businessObject]);
  }

  /** A picture shows the document, not the selection outlines; the selection comes back after. */
  async withoutSelection<T>(task: () => Promise<T>): Promise<T> {
    const selected = this.#selection.get();
    this.#selection.select(null);
    try {
      return await task();
    } finally {
      if (selected.length > 0) this.#selection.select(selected);
    }
  }
}

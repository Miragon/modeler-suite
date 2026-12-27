import type { InjectorLike } from "../diagram-js/index.js";
import type { IdeElementsSurface } from "./ide-presence.js";

type ElementBox = NonNullable<ReturnType<NonNullable<IdeElementsSurface["bounds"]>>>;

interface DiagramElement extends Partial<ElementBox> {
  id: string;
}
interface SelectionLike {
  get(): DiagramElement[];
  select(elements: DiagramElement[] | null): void;
}
interface ElementRegistryLike {
  get(id: string): DiagramElement | undefined;
}

/**
 * The canvas's selection across an import and a picture export. A picture export keeps the canvas
 * ids. An import keeps the element surface's ids for the elements it reports: an element created or
 * renamed on the canvas keeps its canvas id until the next import, which gives it the document's
 * id, and its old canvas id may then name another element (Wardley Maps). Whatever the surface
 * does not report, such as an arrow, keeps its canvas id.
 */
export class KeptSelection {
  readonly #selection: SelectionLike | undefined;
  readonly #registry: ElementRegistryLike;
  readonly #surface: IdeElementsSurface | undefined;

  constructor(diagram: InjectorLike, surface: IdeElementsSurface | undefined) {
    this.#selection = KeptSelection.#selectionOf(diagram);
    this.#registry = diagram.get<ElementRegistryLike>("elementRegistry");
    this.#surface = surface;
  }

  idsAcrossImport(): string[] {
    const elements = this.#selection?.get() ?? [];
    const surfaceIds = this.#surfaceIds();
    const unmatched = elements.filter(({ id }) => !surfaceIds.includes(id));
    if (unmatched.length === 0) return surfaceIds;
    const boxes = surfaceIds.map((id) => this.#surface?.bounds?.(id));
    const isReported = (element: DiagramElement): boolean =>
      boxes.some((box) => box !== undefined && KeptSelection.#isBoxOf(element, box));
    return [
      ...surfaceIds,
      ...unmatched.filter((element) => !isReported(element)).map(({ id }) => id),
    ];
  }

  reselect(ids: readonly string[]): void {
    const elements = [...new Set(ids)]
      .map((id) => this.#registry.get(id))
      .filter((element): element is DiagramElement => element !== undefined);
    if (elements.length) this.#selection?.select(elements);
  }

  /** Runs `task` with nothing selected, then selects the same elements again. */
  async hiddenDuring<T>(task: () => Promise<T>): Promise<T> {
    const ids = this.#selection?.get().map(({ id }) => id) ?? [];
    this.#selection?.select(null);
    try {
      return await task();
    } finally {
      this.reselect(ids);
    }
  }

  #surfaceIds(): string[] {
    try {
      return this.#surface?.selection() ?? [];
    } catch {
      return [];
    }
  }

  static #isBoxOf(element: DiagramElement, box: ElementBox): boolean {
    return (
      element.x === box.x &&
      element.y === box.y &&
      element.width === box.width &&
      element.height === box.height
    );
  }

  static #selectionOf(diagram: InjectorLike): SelectionLike | undefined {
    try {
      return diagram.get<SelectionLike>("selection");
    } catch {
      return undefined;
    }
  }
}

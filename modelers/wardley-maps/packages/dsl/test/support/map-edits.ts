import type { MapEdge, MapElement, WardleyMap } from "@miragon/wardley-schema-model";

/** Line-level difference between two texts (longest common subsequence). */
export function lineDiff(before: string, after: string): { removed: string[]; added: string[] } {
  const a = before.split(/\r?\n/);
  const b = after.split(/\r?\n/);
  const common: number[][] = Array.from({ length: a.length + 1 }, () =>
    Array.from<number>({ length: b.length + 1 }).fill(0),
  );
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      common[i]![j] =
        a[i] === b[j]
          ? common[i + 1]![j + 1]! + 1
          : Math.max(common[i + 1]![j]!, common[i]![j + 1]!);
    }
  }
  const removed: string[] = [];
  const added: string[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      i++;
      j++;
    } else if (common[i + 1]![j]! >= common[i]![j + 1]!) removed.push(a[i++]!);
    else added.push(b[j++]!);
  }
  return { removed: [...removed, ...a.slice(i)], added: [...added, ...b.slice(j)] };
}

const RENDERER_TYPE_ORDER = ["attitude", "pipeline", "note", "component", "anchor", "annotation"];

/** A map as a test edits it, by element names: every change returns a new `MapEdit`. */
export class MapEdit {
  private constructor(readonly map: WardleyMap) {}

  static of(map: WardleyMap): MapEdit {
    return new MapEdit(map);
  }

  element(label: string): MapElement {
    const found = this.map.elements.find((el) => el.label === label);
    if (!found) throw new Error(`No element "${label}"`);
    return found;
  }

  changed(label: string, change: (el: MapElement) => MapElement): MapEdit {
    const target = this.element(label);
    return new MapEdit({
      ...this.map,
      elements: this.map.elements.map((el) => (el === target ? change(el) : el)),
    });
  }

  movedTo(label: string, position: { visibility: number; evolution: number }): MapEdit {
    return this.changed(label, (el) => ({ ...el, position }) as MapElement);
  }

  renamed(label: string, newLabel: string): MapEdit {
    return this.changed(label, (el) => ({ ...el, label: newLabel }) as MapElement);
  }

  /** Deletes an element the way the modeler does: its edges go with it, its children stay behind. */
  withoutElement(label: string): MapEdit {
    const target = this.element(label);
    const elements = this.map.elements
      .filter((el) => el !== target)
      .map((el): MapElement => {
        if (el.elementType === "component" && el.pipelineId === target.id) {
          const { pipelineId: _removed, ...rest } = el;
          return rest;
        }
        if (el.elementType === "pipeline") {
          return { ...el, childIds: el.childIds.filter((id) => id !== target.id) };
        }
        return el;
      });
    const edges = this.map.edges.filter((edge) => edge.from !== target.id && edge.to !== target.id);
    return new MapEdit({ ...this.map, elements, edges });
  }

  withElements(...elements: MapElement[]): MapEdit {
    return new MapEdit({ ...this.map, elements: [...this.map.elements, ...elements] });
  }

  withEdges(...edges: MapEdge[]): MapEdit {
    return new MapEdit({ ...this.map, edges: [...this.map.edges, ...edges] });
  }

  /** A dependency between two of the map's elements, by their names. */
  dependency(id: string, from: string, to: string): MapEdge {
    return {
      id,
      edgeType: "dependency",
      from: this.element(from).id,
      to: this.element(to).id,
    };
  }

  /** The element order the modeler exports: grouped by drawing layer, not by source line. */
  inRendererOrder(): MapEdit {
    const rank = (el: MapElement) => {
      const index = RENDERER_TYPE_ORDER.indexOf(el.elementType);
      return index < 0 ? RENDERER_TYPE_ORDER.length : index;
    };
    return new MapEdit({
      ...this.map,
      elements: [...this.map.elements].sort((a, b) => rank(a) - rank(b)),
    });
  }
}

export function component(
  id: string,
  label: string,
  visibility: number,
  evolution: number,
): MapElement {
  return { id, elementType: "component", label, position: { visibility, evolution } };
}

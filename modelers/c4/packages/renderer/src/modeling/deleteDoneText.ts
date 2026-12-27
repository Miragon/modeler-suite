import type { DeleteDoneEvent, DeletedItems } from "../model/index.js";

/** The text of one `c4.delete.done`. */
class DeleteDoneText {
  readonly #event: DeleteDoneEvent;

  constructor(event: DeleteDoneEvent) {
    this.#event = event;
  }

  static #count(items: DeletedItems): number {
    return items.elements.length + items.relationships.length;
  }

  static #counted(amount: number, noun: string): string {
    return `${amount} ${noun}${amount === 1 ? "" : "s"}`;
  }

  /** One item by its name, more by their number per kind: "2 elements and 1 relationship". */
  static #described(items: DeletedItems): string {
    const [element] = items.elements;
    const [relationship] = items.relationships;
    if (DeleteDoneText.#count(items) === 1) {
      return element ?? `the relationship ${relationship ?? ""}`;
    }
    const parts = [
      items.elements.length > 0
        ? DeleteDoneText.#counted(items.elements.length, "element")
        : undefined,
      items.relationships.length > 0
        ? DeleteDoneText.#counted(items.relationships.length, "relationship")
        : undefined,
    ];
    return parts.filter((part) => part !== undefined).join(" and ");
  }

  text(): string | undefined {
    const { fromModel, fromView } = this.#event;
    const deleted = DeleteDoneText.#count(fromModel);
    const removed = DeleteDoneText.#count(fromView);
    if (deleted === 0 && removed === 0) return undefined;
    if (deleted > 0 && removed > 0) {
      return `Deleted ${DeleteDoneText.#described(fromModel)} from the model and removed ${DeleteDoneText.#described(fromView)} from this view.`;
    }
    if (deleted > 0) {
      return `Deleted ${DeleteDoneText.#described(fromModel)} from the model. No other view showed ${deleted === 1 ? "it" : "them"}.`;
    }
    return `Removed ${DeleteDoneText.#described(fromView)} from this view. ${removed === 1 ? "It stays" : "They stay"} in the model.`;
  }
}

/**
 * What Delete did (`c4.delete.done`), as the web app's info toast and the VS Code notification say
 * it (guide §9: the same text in every host): from the model when no other view showed it, else
 * from this view only (SPEC 5.4). Undefined when it took no selected item.
 */
export function deleteDoneText(event: DeleteDoneEvent): string | undefined {
  return new DeleteDoneText(event).text();
}

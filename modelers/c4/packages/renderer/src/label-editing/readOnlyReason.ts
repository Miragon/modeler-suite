import type { C4Document } from "@miragon/c4-dsl";
import type { ElementId, FieldName, FieldSource } from "@miragon/c4-schema-model";

/** Why a field of the document cannot be edited here (SPEC 5.6). */
export class ReadOnlyReason {
  readonly #document: C4Document;

  constructor(document: C4Document) {
    this.#document = document;
  }

  /** Undefined when the field can be edited. */
  of(
    id: ElementId | undefined,
    field: FieldName,
    source: FieldSource,
    bulk: "element" | "relationship" | undefined,
  ): string | undefined {
    if (bulk === "relationship") return "Set by a !relationships statement. Edit it in the text.";
    if (source.editable) return undefined;
    switch (source.reason) {
      case "substitution": {
        const constant =
          id === undefined ? undefined : this.#document.substitutedConstant(id, field);
        return constant
          ? `Set with “${constant}”. Edit the constant in the text.`
          : "Set with a constant. Edit the constant in the text.";
      }
      case "bulk":
        return "Set by an !elements statement. Edit it in the text.";
      case "several-statements":
        return field === "tags"
          ? "Tags are set in several places. Edit them in the text."
          : "Set in several places. Edit it in the text.";
      case "include":
        return "Set in an included file. Edit it there.";
      default:
        return "Can't be edited here. Edit it in the text.";
    }
  }
}

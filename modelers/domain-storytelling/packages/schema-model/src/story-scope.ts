/** The fields of an EGN story's scope, by their names in the file. */
export type StoryScopeFieldName = "granularity" | "pointInTime" | "domainPurity";

/** A value of a scope field: the token the file holds and what a reader calls it. */
interface StoryScopeChoice {
  readonly value: string;
  readonly label: string;
}

/** Choices that belong together, under a name of their own where a field has more than one group. */
interface StoryScopeChoiceGroup {
  readonly label?: string;
  readonly choices: readonly StoryScopeChoice[];
}

export interface StoryScopeField {
  readonly name: StoryScopeFieldName;
  readonly label: string;
  readonly groups: readonly StoryScopeChoiceGroup[];
}

/**
 * How a story is framed (EGN 4), in egon.io's words: its granularity, as a grain or as a goal
 * level, its point in time and its domain purity. Each value is optional, and a file may hold one
 * that is not listed here, such as one a newer egon.io writes, which egon-core keeps.
 */
export const STORY_SCOPE_FIELDS: readonly StoryScopeField[] = Object.freeze([
  {
    name: "granularity",
    label: "Granularity",
    groups: [
      {
        label: "Coarse, medium, fine",
        choices: [
          { value: "coarse-grained", label: "Coarse-grained" },
          { value: "medium-grained", label: "Medium-grained" },
          { value: "fine-grained", label: "Fine-grained" },
        ],
      },
      {
        label: "Goal level",
        choices: [
          { value: "cloud-level", label: "Cloud level" },
          { value: "kite-level", label: "Kite level" },
          { value: "sea-level", label: "Sea level" },
          { value: "fish-level", label: "Fish level" },
          { value: "clam-level", label: "Clam level" },
        ],
      },
    ],
  },
  {
    name: "pointInTime",
    label: "Point in time",
    groups: [
      {
        choices: [
          { value: "as-is", label: "As is" },
          { value: "to-be", label: "To be" },
        ],
      },
    ],
  },
  {
    name: "domainPurity",
    label: "Domain purity",
    groups: [
      {
        choices: [
          { value: "pure", label: "Pure" },
          { value: "digitalized", label: "Digitalized" },
        ],
      },
    ],
  },
]);

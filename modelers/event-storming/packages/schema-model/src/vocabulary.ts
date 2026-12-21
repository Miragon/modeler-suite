/**
 * The board's vocabulary: the names its stickies use per kind, compared after normalisation, so
 * the editor can suggest an established name and point at spelling variants. Derived from the
 * board every time, never stored, so the schema and the DSL stay unchanged.
 */

import type { ElementType } from "./types.js";

/**
 * The sticky kinds whose labels name things of the domain. Hotspots and notes are free text and
 * drawings have no label, so they stay out of the vocabulary.
 */
export const VOCABULARY_STICKY_KINDS = [
  "event",
  "command",
  "actor",
  "aggregate",
  "policy",
  "readmodel",
  "external",
] as const satisfies readonly ElementType[];

export type VocabularyStickyKind = (typeof VOCABULARY_STICKY_KINDS)[number];

export function isVocabularyStickyKind(kind: string): kind is VocabularyStickyKind {
  return (VOCABULARY_STICKY_KINDS as readonly string[]).includes(kind);
}

/**
 * The name the palette and the keys give a new sticky of each kind until it is renamed; the next
 * one of a kind gets a number ("Domain Event 2"). Notes and drawings have none.
 * `isPlaceholderLabel` reads each of these names as a placeholder on a sticky of every kind.
 */
export const PLACEHOLDER_LABELS = {
  event: "Domain Event",
  command: "Command",
  actor: "Actor",
  aggregate: "Aggregate",
  policy: "Policy",
  readmodel: "Read Model",
  external: "External System",
  hotspot: "Hotspot",
} as const satisfies Partial<Record<ElementType, string>>;

const PLACEHOLDER_KINDS: ReadonlySet<string> = new Set(Object.keys(PLACEHOLDER_LABELS));
const PLACEHOLDER_NAMES: readonly string[] = Object.values(PLACEHOLDER_LABELS);

/** The placeholder name of a new sticky, alone or with a number ("Domain Event 2"). */
class PlaceholderName {
  readonly #placeholder: string;

  constructor(placeholder: string) {
    this.#placeholder = placeholder;
  }

  matches(stored: string): boolean {
    if (stored === this.#placeholder) return true;
    return (
      stored.startsWith(`${this.#placeholder} `) &&
      /^\d+$/.test(stored.slice(this.#placeholder.length + 1))
    );
  }
}

/**
 * Whether `label` is a placeholder on a sticky of `kind`: the name a new sticky of any kind gets
 * until it is renamed, alone or numbered ("Aggregate", "Domain Event 2"), also after its kind
 * changed and also where a board means it as a domain name (an aggregate "Policy"). Read as a
 * `.storm` file stores it, trimmed, with an empty label as the placeholder the file writes, so a
 * board answers the same after a save. Notes and drawings have no placeholder.
 */
export function isPlaceholderLabel(kind: ElementType, label: string): boolean {
  if (!PLACEHOLDER_KINDS.has(kind)) return false;
  const stored = label.trim();
  if (stored === "") return true;
  return PLACEHOLDER_NAMES.some((placeholder) => new PlaceholderName(placeholder).matches(stored));
}

/** A sticky as the vocabulary reads it; every `BoardElement` fits. */
export interface LabelledSticky {
  readonly id: string;
  readonly elementType: ElementType;
  readonly label: string;
}

/** One way a term is written on the board, with the stickies that write it so. */
export interface LabelSpelling {
  readonly label: string;
  readonly elementIds: readonly string[];
}

/** A name of one sticky kind, in every spelling the board uses for it. */
export interface VocabularyTerm {
  readonly kind: VocabularyStickyKind;
  /** `normalizeLabel` of each of its spellings. */
  readonly key: string;
  /** The spelling most stickies use; on a tie, the one met first. */
  readonly label: string;
  /** The preferred spelling first, then by the number of stickies, then in the order met. */
  readonly spellings: readonly LabelSpelling[];
  /** How many stickies carry the term, in any spelling. */
  readonly count: number;
}

/** How many suggestions `suggestLabels` gives unless told otherwise. */
export const DEFAULT_SUGGESTION_LIMIT = 8;

const CAMEL_CASE_BOUNDARY = /(\p{Ll}|\p{Nd})(\p{Lu})/gu;
const APOSTROPHES = /['‘’ʼ`´]/gu;
const WORD_SEPARATORS = /[^\p{L}\p{M}\p{N}]+/u;
const DIGITS_ONLY = /^\p{N}+$/u;
const AMERICAN_IZE = /iz(e|ed|es|er|ers|ing|ation|ations)$/u;
/**
 * The British doubled `l` before an ending, after an unstressed `a` or `e` of a longer word:
 * `cancelled`, `modelling`, `signalled`, `traveller`. Short words keep it, so `filled` and
 * `filed` stay apart.
 */
const BRITISH_DOUBLED_L = /^(.*[aeiou][^aeiou]*[ae])ll(ed|ing|er)$/u;
const KEEPS_FINAL_S = /(ss|us|is)$/u;
/**
 * Where an English `-es` plural keeps its `e`: after a sibilant (`boxes`, `statuses`) and in
 * `-ies` (`policies`). The `e` goes in the singular too (`purchase`), so both read alike, while
 * `plane` and `plan` or `Akte` and `Akt` stay apart.
 */
const PLURAL_E = /(s|x|z|ch|sh|i)e$/u;

/**
 * German plural endings that leave no doubt about their singular, after the umlauts are folded
 * (`-täten` reads `-taeten`).
 */
const GERMAN_PLURALS: ReadonlyArray<readonly [plural: string, singular: string]> = [
  ["ungen", "ung"],
  ["heiten", "heit"],
  ["keiten", "keit"],
  ["schaften", "schaft"],
  ["ionen", "ion"],
  ["taeten", "taet"],
  ["innen", "in"],
  ["nisse", "nis"],
];

const FOLDED_LETTERS: Readonly<Record<string, string>> = { ß: "ss", ä: "ae", ö: "oe", ü: "ue" };

/** A label as the comparison reads it: its words, and the key of each word. */
class LabelWords {
  /** The label in lower-case words, split at spaces, punctuation and camel-case boundaries. */
  readonly written: readonly string[];

  constructor(label: string) {
    this.written = label
      .normalize("NFKC")
      .replace(CAMEL_CASE_BOUNDARY, "$1 $2")
      .replace(APOSTROPHES, "")
      .toLowerCase()
      .replace(/[ßäöü]/gu, (letter) => FOLDED_LETTERS[letter] ?? letter)
      .split(WORD_SEPARATORS)
      .filter((word) => word.length > 0);
  }

  /** Each word as the comparison sees it. */
  compared(): string[] {
    return this.written.map((word) => LabelWords.#keyOf(word));
  }

  static #singularOf(word: string): string {
    for (const [plural, singular] of GERMAN_PLURALS) {
      if (word.length > plural.length + 1 && word.endsWith(plural)) {
        return word.slice(0, -plural.length) + singular;
      }
    }
    let stem = word;
    if (stem.length >= 4 && stem.endsWith("s") && !KEEPS_FINAL_S.test(stem)) {
      stem = stem.slice(0, -1);
    }
    if (stem.length >= 4 && PLURAL_E.test(stem)) stem = stem.slice(0, -1);
    if (stem.length >= 3 && stem.endsWith("y")) stem = `${stem.slice(0, -1)}i`;
    return stem;
  }

  /** One word as the comparison sees it: singular, British -ise, a British doubled l single. */
  static #keyOf(word: string): string {
    if (DIGITS_ONLY.test(word)) return word;
    return LabelWords.#singularOf(word.replace(AMERICAN_IZE, "is$1")).replace(
      BRITISH_DOUBLED_L,
      "$1l$2",
    );
  }
}

/**
 * The form two labels are compared in: equal keys mean they differ only in spelling. It ignores
 * case (`ß` as `ss`, `ä`, `ö`, `ü` as `ae`, `oe`, `ue`), whitespace, punctuation and camel case,
 * reads simple English and German plurals as their singular, `-ize` as `-ise` and the British
 * doubled `l` as single. Other letters count (`Plan` and `Plane`, `Filled` and `Filed` differ). An
 * empty key means the label names nothing.
 */
export function normalizeLabel(label: string): string {
  return new LabelWords(label).compared().join("");
}

/** One term's stickies as they are met, and how each is spelled. */
class TermDraft {
  readonly #spellings = new Map<string, string[]>();

  constructor(
    readonly kind: VocabularyStickyKind,
    readonly key: string,
  ) {}

  add(sticky: LabelledSticky): void {
    const elementIds = this.#spellings.get(sticky.label);
    if (elementIds) elementIds.push(sticky.id);
    else this.#spellings.set(sticky.label, [sticky.id]);
  }

  term(): VocabularyTerm {
    const spellings = [...this.#spellings]
      .map(([label, elementIds]) => ({ label, elementIds }))
      .sort((first, second) => second.elementIds.length - first.elementIds.length);
    return {
      kind: this.kind,
      key: this.key,
      label: spellings[0]!.label,
      spellings,
      count: spellings.reduce((sum, spelling) => sum + spelling.elementIds.length, 0),
    };
  }
}

/**
 * The vocabulary of `stickies` (for a board, its `elements`): one term per kind and normalised
 * label, in the order of `VOCABULARY_STICKY_KINDS`, then in the order the terms are met. Stickies
 * of other kinds and labels without a word are left out.
 */
export function collectVocabulary(stickies: Iterable<LabelledSticky>): VocabularyTerm[] {
  const drafts = new Map<string, TermDraft>();
  for (const sticky of stickies) {
    const kind = sticky.elementType;
    if (!isVocabularyStickyKind(kind)) continue;
    const key = normalizeLabel(sticky.label);
    if (key === "") continue;
    const id = `${kind} ${key}`;
    let draft = drafts.get(id);
    if (!draft) {
      draft = new TermDraft(kind, key);
      drafts.set(id, draft);
    }
    draft.add(sticky);
  }
  const terms = [...drafts.values()].map((termDraft) => termDraft.term());
  return VOCABULARY_STICKY_KINDS.flatMap((kind) => terms.filter((term) => term.kind === kind));
}

/** The terms the board writes in more than one way. */
export function spellingVariants(vocabulary: readonly VocabularyTerm[]): VocabularyTerm[] {
  return vocabulary.filter((term) => term.spellings.length > 1);
}

/** How well a typed query meets a term, for the order of the suggestions. */
class SuggestionRank {
  readonly #queries: readonly string[];

  constructor(queries: readonly string[]) {
    this.#queries = queries;
  }

  /**
   * Where a query meets the term: 0 at its start, 1 at the start of a later word, else none. The
   * words count as compared and as written, so a half-typed `Cancell` still finds `Cancelled`.
   */
  of(term: VocabularyTerm): number | undefined {
    const queries = this.#queries;
    if (queries.some((query) => term.key.startsWith(query))) return 0;
    const words = new LabelWords(term.label);
    const written = words.written;
    const compared = words.compared();
    for (let start = 0; start < written.length; start++) {
      const rests = [compared, written].map((words) => words.slice(start).join(""));
      if (rests.some((rest) => queries.some((query) => rest.startsWith(query)))) {
        return start === 0 ? 0 : 1;
      }
    }
    return undefined;
  }
}

/**
 * The terms of `kind` worth offering while `typed` is being written: those whose normalised
 * label, or one of its later words, starts with what is typed, the ones it starts with first, then
 * the most used. The last typed word counts as written so far, so `Pay` finds `Payment`. A term
 * whose preferred spelling is exactly `typed` is left out, since it offers nothing new.
 */
export function suggestLabels(
  vocabulary: readonly VocabularyTerm[],
  kind: VocabularyStickyKind,
  typed: string,
  limit: number = DEFAULT_SUGGESTION_LIMIT,
): VocabularyTerm[] {
  const words = new LabelWords(typed);
  const last = words.written.at(-1);
  if (last === undefined) return [];
  const compared = words.compared();
  const leading = compared.slice(0, -1).join("");
  const queries = [...new Set([`${leading}${compared.at(-1)!}`, `${leading}${last}`])];
  const wanted = typed.trim();
  const rankOf = new SuggestionRank(queries);
  return vocabulary
    .filter((term) => term.kind === kind && term.label !== wanted)
    .flatMap((term) => {
      const rank = rankOf.of(term);
      return rank === undefined ? [] : [{ term, rank }];
    })
    .sort((first, second) => first.rank - second.rank || second.term.count - first.term.count)
    .slice(0, Math.max(0, limit))
    .map(({ term }) => term);
}

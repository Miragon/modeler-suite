/**
 * The board's aggregates with the commands they handle and the events they lead to, read from the
 * arrows command → aggregate → event. "Repeat, never reuse" scatters an aggregate over the
 * timeline; grouping by name, compared with `normalizeLabel`, brings its behaviour together.
 */

import { TimelineOrder } from "./layout.js";
import type { Arrow, BoardElement } from "./types.js";
import { isPlaceholderLabel, normalizeLabel, type LabelSpelling } from "./vocabulary.js";

/** A sticky as the grouping reads it; every `BoardElement` fits. */
export type PlacedSticky = Pick<BoardElement, "id" | "elementType" | "label" | "position">;

/** An arrow as the grouping reads it; every `Arrow` fits. */
export type ArrowEnds = Pick<Arrow, "from" | "to">;

/** What `groupByAggregate` reads; an `EventStormingBoard` fits. */
export interface AggregateBoard {
  readonly elements: readonly PlacedSticky[];
  readonly edges: readonly ArrowEnds[];
}

/** The stickies of one kind that carry one name, in any spelling. */
export interface NamedStickies {
  /** `normalizeLabel` of the name; empty for a label without a word, which names nothing. */
  readonly key: string;
  /** The spelling most of the stickies use; on a tie, the one first on the timeline. */
  readonly label: string;
  /** Every spelling with the stickies that write it, the preferred one first. */
  readonly spellings: readonly LabelSpelling[];
  /** The stickies in timeline order. */
  readonly elementIds: readonly string[];
}

/** A command and an event that an arrow into and an arrow out of one aggregate sticky join. */
export interface CommandEventPair {
  /** One of the group's `commands`. */
  readonly command: NamedStickies;
  /** One of the group's `events`. */
  readonly event: NamedStickies;
}

/** One aggregate of the board, however often the timeline repeats it. */
export interface AggregateGroup {
  readonly aggregate: NamedStickies;
  /** The commands with an arrow into one of the aggregate's stickies, once per name. */
  readonly commands: readonly NamedStickies[];
  /** The domain events with an arrow from one of the aggregate's stickies, once per name. */
  readonly events: readonly NamedStickies[];
  /** Which command leads to which event, once per pair of names, in the order of the lists. */
  readonly pairs: readonly CommandEventPair[];
}

/** One name's stickies as they are met, and how each is spelled. */
class NameDraft {
  readonly #spellings = new Map<string, string[]>();
  readonly #elementIds: string[] = [];

  constructor(readonly key: string) {}

  add(sticky: PlacedSticky): void {
    this.#elementIds.push(sticky.id);
    const spelledSo = this.#spellings.get(sticky.label);
    if (spelledSo) spelledSo.push(sticky.id);
    else this.#spellings.set(sticky.label, [sticky.id]);
  }

  /** The name, spelled as most of its stickies spell it. */
  named(): NamedStickies {
    const spellings = [...this.#spellings]
      .map(([label, elementIds]) => ({ label, elementIds }))
      .sort((first, second) => second.elementIds.length - first.elementIds.length);
    return { key: this.key, label: spellings[0]!.label, spellings, elementIds: this.#elementIds };
  }

  /**
   * The names of `stickies`, in timeline order, each with its stickies. A label without a word
   * groups with no other sticky: two stickies called `?` are two unknowns.
   */
  static namesOf(stickies: readonly PlacedSticky[]): Map<string, NamedStickies> {
    const drafts = new Map<string, NameDraft>();
    const nameIdOf = new Map<string, string>();
    for (const sticky of stickies) {
      const key = normalizeLabel(sticky.label);
      // A key holds letters and digits only, so an id behind a space never meets one.
      const nameId = key === "" ? ` ${sticky.id}` : key;
      nameIdOf.set(sticky.id, nameId);
      let draft = drafts.get(nameId);
      if (!draft) {
        draft = new NameDraft(key);
        drafts.set(nameId, draft);
      }
      draft.add(sticky);
    }
    const names = new Map<string, NamedStickies>();
    for (const [nameId, draft] of drafts) names.set(nameId, draft.named());
    const byStickyId = new Map<string, NamedStickies>();
    for (const [stickyId, nameId] of nameIdOf) byStickyId.set(stickyId, names.get(nameId)!);
    return byStickyId;
  }

  /** The distinct names among `named`, in the order they are first met. */
  static distinct(named: Iterable<NamedStickies>): NamedStickies[] {
    return [...new Set(named)];
  }
}

/**
 * The aggregates of `board`, each with the commands it handles and the events it leads to:
 *
 * - Aggregates whose labels `normalizeLabel` reads alike form one group, labelled with the
 *   spelling most of them use.
 * - A command joins a group by an arrow into one of its aggregates, an event by an arrow from one
 *   of them. No other arrow and no other kind of sticky counts. Commands and events are listed once
 *   per name, so a command that reaches two aggregates is in both groups.
 * - A pair joins a command and an event that one and the same aggregate sticky connects, never
 *   across two steps of the timeline.
 * - An aggregate without arrows forms a group with empty lists; a command or event that reaches no
 *   aggregate is in none. An aggregate still named as a placeholder (`isPlaceholderLabel`, an empty
 *   one included) forms no group. A label without a word is a group or an entry of its own, with an
 *   empty `key`.
 *
 * Groups, their commands and events and the sticky ids of every name come in timeline order
 * (`Board.timeline()`). Arrows to stickies the board does not hold are left out.
 */
export function groupByAggregate(board: AggregateBoard): AggregateGroup[] {
  const stickies = new Map<string, PlacedSticky>();
  for (const element of board.elements) {
    if (!stickies.has(element.id)) stickies.set(element.id, element);
  }
  const ordered = new TimelineOrder(stickies.values()).sorted();
  const ofKind = (kind: PlacedSticky["elementType"]): PlacedSticky[] =>
    ordered.filter((sticky) => sticky.elementType === kind);

  const commandsInto = new Map<string, Set<string>>();
  const eventsOutOf = new Map<string, Set<string>>();
  const link = (links: Map<string, Set<string>>, aggregateId: string, otherId: string): void => {
    let others = links.get(aggregateId);
    if (!others) {
      others = new Set();
      links.set(aggregateId, others);
    }
    others.add(otherId);
  };
  for (const edge of board.edges) {
    const from = stickies.get(edge.from);
    const to = stickies.get(edge.to);
    if (!from || !to) continue;
    if (from.elementType === "command" && to.elementType === "aggregate") {
      link(commandsInto, to.id, from.id);
    } else if (from.elementType === "aggregate" && to.elementType === "event") {
      link(eventsOutOf, from.id, to.id);
    }
  }

  const aggregateNames = NameDraft.namesOf(
    ofKind("aggregate").filter((sticky) => !isPlaceholderLabel(sticky.elementType, sticky.label)),
  );
  return NameDraft.distinct(aggregateNames.values()).map((aggregate) => {
    const linked = (links: Map<string, Set<string>>): PlacedSticky[] => {
      const ids = new Set(aggregate.elementIds.flatMap((id) => [...(links.get(id) ?? [])]));
      return ordered.filter((sticky) => ids.has(sticky.id));
    };
    const commandNames = NameDraft.namesOf(linked(commandsInto));
    const eventNames = NameDraft.namesOf(linked(eventsOutOf));
    const commands = NameDraft.distinct(commandNames.values());
    const events = NameDraft.distinct(eventNames.values());

    const paired = new Map<NamedStickies, Set<NamedStickies>>();
    for (const aggregateId of aggregate.elementIds) {
      for (const commandId of commandsInto.get(aggregateId) ?? []) {
        const command = commandNames.get(commandId)!;
        let following = paired.get(command);
        if (!following) {
          following = new Set();
          paired.set(command, following);
        }
        for (const eventId of eventsOutOf.get(aggregateId) ?? []) {
          following.add(eventNames.get(eventId)!);
        }
      }
    }
    const pairs = commands.flatMap((command) =>
      events
        .filter((event) => paired.get(command)?.has(event))
        .map((event) => ({ command, event })),
    );
    return { aggregate, commands, events, pairs };
  });
}

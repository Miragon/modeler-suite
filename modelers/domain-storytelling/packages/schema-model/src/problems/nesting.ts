/**
 * egon-core's two bounds on nesting (`MAX_JSON_DEPTH` and `GROUP_NESTING_LIMIT`, both 1,000): its
 * import refuses a document with an object or list deeper than that, and one whose groups nest
 * deeper than that.
 */
export const NESTING_LIMIT = 1000;

/** How deep the objects and lists of one value lie, read without recursion. */
export class ValueNesting {
  /** `level` is where `value` lies: 1 for the document, 2 for a level written as JSON text. */
  constructor(
    private readonly value: unknown,
    private readonly level: number,
  ) {}

  /** Whether an object or a list of the value lies deeper than `NESTING_LIMIT` levels. */
  exceedsLimit(): boolean {
    const pending: [unknown, number][] = [[this.value, this.level]];
    for (let next = pending.pop(); next; next = pending.pop()) {
      const [value, level] = next;
      if (typeof value !== "object" || value === null) continue;
      if (level > NESTING_LIMIT) return true;
      for (const field of Object.values(value)) pending.push([field, level + 1]);
    }
    return false;
  }
}

/** An element record of the story, of which the group nesting reads `id`, `type` and `parent`. */
type ElementRecord = Readonly<Record<string, unknown>>;

const GROUP_PREFIX = "domainStory:group";

/**
 * The groups of a story as egon-core's import nests them (`resolveElementReferences`, ADR DOC-2):
 * a group lies in the group its non-empty `parent` names, unless that names no group or the group
 * lies on a cycle of groups: then it lies at the root. A member of a group whose own `parent`
 * does not resolve stays its member (egon-core#395). Walked with explicit stacks, so a story
 * whose groups nest thousands deep is read in linear time.
 */
export class GroupNesting {
  readonly #groupsById = new Map<string, ElementRecord>();
  readonly #enclosing = new Map<ElementRecord, ElementRecord>();

  constructor(elements: readonly ElementRecord[]) {
    for (const element of elements) {
      const { id, type } = element;
      if (typeof id === "string" && !this.#groupsById.has(id) && GroupNesting.#isGroup(type))
        this.#groupsById.set(id, element);
    }
    for (const group of this.#groupsById.values()) {
      const parent = group["parent"];
      const enclosing = typeof parent === "string" ? this.#groupsById.get(parent) : undefined;
      if (enclosing) this.#enclosing.set(group, enclosing);
    }
    this.#cutCycles();
  }

  /** The groups that lie one level deeper than `NESTING_LIMIT`, in the order of the story. */
  tooDeep(): ElementRecord[] {
    const depths = new Map<ElementRecord, number>();
    const depthOf = (group: ElementRecord): number => {
      const walk: ElementRecord[] = [];
      for (
        let at: ElementRecord | undefined = group;
        at && !depths.has(at);
        at = this.#enclosing.get(at)
      )
        walk.push(at);
      for (let at = walk.pop(); at; at = walk.pop()) {
        const enclosing = this.#enclosing.get(at);
        depths.set(at, enclosing ? depths.get(enclosing)! + 1 : 1);
      }
      return depths.get(group)!;
    };
    return [...this.#groupsById.values()].filter((group) => depthOf(group) === NESTING_LIMIT + 1);
  }

  /** Every group on a cycle of groups lies at the root, which ends each chain of groups. */
  #cutCycles(): void {
    const settled = new Set<ElementRecord>();
    for (const start of this.#groupsById.values()) {
      const path: ElementRecord[] = [];
      const onPath = new Set<ElementRecord>();
      let at: ElementRecord | undefined = start;
      while (at && !settled.has(at) && !onPath.has(at)) {
        path.push(at);
        onPath.add(at);
        at = this.#enclosing.get(at);
      }
      if (at && onPath.has(at)) {
        for (const member of path.slice(path.indexOf(at))) this.#enclosing.delete(member);
      }
      for (const walked of path) settled.add(walked);
    }
  }

  static #isGroup(type: unknown): boolean {
    return typeof type === "string" && type.startsWith(GROUP_PREFIX);
  }
}

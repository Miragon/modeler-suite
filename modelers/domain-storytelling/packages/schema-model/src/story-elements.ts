import type { JsonRecord } from "./story-content.js";

/**
 * The element types by the prefix of an element's `type`: an actor's and a work object's type goes
 * on with its icon name (`domainStory:actorPerson`).
 */
export const ACTOR = "domainStory:actor";
export const WORK_OBJECT = "domainStory:workObject";
export const ACTIVITY = "domainStory:activity";
export const ANNOTATION_LINK = "domainStory:connection";
export const GROUP = "domainStory:group";
export const ANNOTATION = "domainStory:textAnnotation";

export type ConnectionEnd = "source" | "target";

const CONNECTION_ENDS: readonly ConnectionEnd[] = Object.freeze(["source", "target"] as const);

/**
 * The elements of a story and how they refer to each other, as egon-core's import resolves it
 * (`resolveElementReferences`, its ADR DOC-2): the outline and the findings read the rules here,
 * since `egon-core/document` exports no reader of them.
 */
export class StoryElements {
  readonly #records: readonly JsonRecord[];
  readonly #byId: ReadonlyMap<string, JsonRecord>;

  constructor(records: readonly JsonRecord[]) {
    this.#records = records;
    this.#byId = new Map(
      records.flatMap((element) =>
        typeof element["id"] === "string" ? [[element["id"], element] as const] : [],
      ),
    );
  }

  static isOfType(element: JsonRecord | undefined, typePrefix: string): boolean {
    const type = element?.["type"];
    return typeof type === "string" && type.startsWith(typePrefix);
  }

  /** An activity or an annotation link. */
  static isConnection(element: JsonRecord | undefined): boolean {
    return (
      StoryElements.isOfType(element, ACTIVITY) || StoryElements.isOfType(element, ANNOTATION_LINK)
    );
  }

  /** A text on one line: each run of white space becomes one space, and the ends go. */
  static oneLine(value: unknown): string {
    return typeof value === "string" ? value.replace(/\s+/gu, " ").trim() : "";
  }

  withId(id: unknown): JsonRecord | undefined {
    return typeof id === "string" ? this.#byId.get(id) : undefined;
  }

  ofType(typePrefix: string): JsonRecord[] {
    return this.#records.filter((element) => StoryElements.isOfType(element, typePrefix));
  }

  /** The activities or annotation links the import keeps: both ends resolve. */
  keptConnections(typePrefix: string): JsonRecord[] {
    return this.ofType(typePrefix).filter(
      (connection) => this.unresolvedEnds(connection).length === 0,
    );
  }

  /**
   * The ends of an activity or annotation link that name no element it can join, for which the
   * import drops it (`pruneUnreferencedConnections`). An end that names a connection never
   * resolves, kept or dropped, so dropping one connection makes no other invalid.
   */
  unresolvedEnds(connection: JsonRecord): readonly ConnectionEnd[] {
    return CONNECTION_ENDS.filter((end) => {
      const element = this.withId(connection[end]);
      return element === undefined || StoryElements.isConnection(element);
    });
  }

  /**
   * The groups that lie in themselves, however far out: the import puts each at the root, while
   * what lies in one of them stays there. Found in one walk outwards per group not seen before, as
   * a file may put 20,000 groups in each other.
   */
  groupsInThemselves(): ReadonlySet<JsonRecord> {
    const inThemselves = new Set<JsonRecord>();
    const seen = new Set<JsonRecord>();
    for (const start of this.ofType(GROUP)) {
      const walked = new Set<JsonRecord>();
      let group: JsonRecord | undefined = start;
      while (group !== undefined && !seen.has(group)) {
        seen.add(group);
        walked.add(group);
        group = this.enclosingGroup(group);
      }
      if (group === undefined || !walked.has(group)) continue;
      const cycle = [...walked];
      for (const member of cycle.slice(cycle.indexOf(group))) inThemselves.add(member);
    }
    return inThemselves;
  }

  /** The group an element's `parent` names; `undefined` when it names none. */
  enclosingGroup(element: JsonRecord): JsonRecord | undefined {
    const named = this.withId(element["parent"]);
    return StoryElements.isOfType(named, GROUP) ? named : undefined;
  }
}

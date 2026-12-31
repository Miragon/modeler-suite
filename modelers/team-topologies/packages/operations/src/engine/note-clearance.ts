/**
 * The notes of a drawing with lanes, once a batch gave everything its place: one that comes to
 * lie on something it did not lie on before goes the shortest way off it. Where it cannot a
 * line names both, as for a team that comes to stand on a flow of change. The note of an
 * area has its place already (area-notes.ts): what lies there goes.
 */
import { cut } from "@miragon/modeler-operations";

import { NOTE_GAP, TeamArrangement } from "./arrangement.js";
import { Box } from "./box.js";
import { ById } from "./by-id.js";
import type { FlowShape, TextAnnotation } from "./draft.js";
import type { ElementKind } from "./elements.js";
import { Scene } from "./scene.js";
import type { Direction } from "./sweep.js";
import type { TopologyDraft } from "./topology-draft.js";

/** in the order that breaks a tie */
const WAYS: readonly Direction[] = ["down", "right", "up", "left"];

/** a free place for a note, and how far off it is */
interface Way {
  readonly to: Box;
  readonly direction: Direction;
  readonly length: number;
}

export class NoteClearance {
  readonly #draft: TopologyDraft;
  readonly #before: ReadonlyMap<string, Box>;

  /** `before`: where everything stood that the topology had and the ops left */
  constructor(draft: TopologyDraft, before: ReadonlyMap<string, Box>) {
    this.#draft = draft;
    this.#before = before;
  }

  /** every note but the `areas` off what it lies on; `level`: those that stand beside a lane, which they still do where they go right; a line for each, by id, undefined for one that is back where it was */
  run(
    areas: ReadonlySet<string>,
    level: ReadonlySet<string>,
  ): ReadonlyMap<string, string | undefined> {
    const lines = new Map<string, string | undefined>();
    const scene = this.#scene();
    for (const { id } of this.#notes()) {
      if (areas.has(id)) continue;
      const [over] = this.#under(scene, id);
      const way = over === undefined ? undefined : NoteClearance.#wayOff(scene, id, level.has(id));
      if (over === undefined || way === undefined) continue;
      scene.put(id, way.to);
      const isBack = this.#before.get(id)?.is(way.to);
      const line = `moved ${cut(id)} ${way.direction}, off its overlap with ${cut(over)}`;
      lines.set(id, isBack ? undefined : line);
    }
    scene.write();
    return lines;
  }

  /**
   * A line for each pair that lies on each other now and did not before: a note and another one
   * or a team, and a team on a flow of change that stood clear of the teams, or a new one beside
   * the lanes on any flow.
   */
  lines(): string[] {
    const scene = this.#scene();
    const on = (id: string, ...kinds: ElementKind[]): string[] =>
      this.#under(scene, id).filter((other) => kinds.includes(scene.kindOf(other)!));
    const flows = [...new ById(this.#draft.doc.flows.filter(({ id }) => this.#before.has(id)))];
    // an arrow drawn behind the teams grows behind more of them, but for what comes to its side
    const isSaid = (flow: FlowShape): ((team: string) => boolean) => {
      const isClear = !scene.teams().some(({ id }) => this.#stoodOn(flow.id, id));
      const isBeside = (id: string): boolean =>
        !this.#before.has(id) && !TeamArrangement.isRow(scene.team(id)!.type);
      return (team) => isClear || isBeside(team);
    };
    const pairs = [
      ...[...this.#notes()].flatMap(({ id }) =>
        on(id, "annotation", "team").map((other) => [id, other].sort()),
      ),
      ...flows.flatMap((flow) =>
        on(flow.id, "team")
          .filter(isSaid(flow))
          .map((team) => [flow.id, team]),
      ),
    ];
    const lineOf = ([one, two]: readonly string[]): string =>
      `${cut(one!)} and ${cut(two!)} overlap now, which they did not before`;
    return pairs.map(lineOf);
  }

  #scene(): Scene {
    const { doc, began } = this.#draft;
    return Scene.of(doc, new Set(), began);
  }

  #notes(): Iterable<TextAnnotation> {
    return new ById(this.#draft.doc.annotations);
  }

  /** what an element lies on that it did not lie on before */
  #under(scene: Scene, id: string): string[] {
    return scene.hits(scene.box(id), (other) => other !== id && !this.#stoodOn(id, other));
  }

  #stoodOn(id: string, other: string): boolean {
    const [box, under] = [this.#before.get(id), this.#before.get(other)];
    return box !== undefined && under !== undefined && box.overlaps(under);
  }

  static #wayOff(scene: Scene, id: string, isLevel: boolean): Way | undefined {
    const box = scene.box(id);
    const ways = WAYS.flatMap((direction): Way[] => {
      const to = scene.freeSlot(box, direction, NOTE_GAP)?.rect;
      const length = to && Math.abs(to.x - box.x) + Math.abs(to.y - box.y);
      return length === undefined ? [] : [{ to: new Box(to!), direction, length }];
    });
    const beside = isLevel ? ways.find(({ direction }) => direction === "right") : undefined;
    return beside ?? ways.sort((a, b) => a.length - b.length)[0];
  }
}

/**
 * The topology a batch changes in place, as its ops add and drop elements. What an
 * op adds has the schema model's default size (a flow the drawing guide's height) and no
 * place yet: the placement pass gives it one (place.ts).
 */
import {
  ANNOTATION_SPEC,
  FLOW_SPEC,
  INTERACTION_MODE_SPECS,
  type InteractionMode,
  TEAM_TYPE_SPECS,
  type TeamType,
} from "@miragon/team-topologies-schema-model";

import { type Began, TeamArrangement } from "./arrangement.js";
import type { FlowShape, InteractionShape, TeamNode, TextAnnotation, TtDocument } from "./draft.js";
import { DocumentElements, type TopologyElement } from "./elements.js";
import { FLOW_HEIGHT } from "./flow-span.js";

export class TopologyDraft {
  /** what the stream-aligned teams count as: what they were arranged as before the ops, or what the engine tries them as */
  readonly began: Began;
  readonly #doc: TtDocument;
  readonly #elements: Map<string, TopologyElement>;
  readonly #fresh = new Set<string>();
  readonly #unplaced = new Set<string>();
  readonly #anew = new Set<string>();
  readonly #leaving = new Set<string>();
  /** the lanes that a move takes out of their stack: in nobody's way until they have their other place */
  readonly leaving: ReadonlySet<string> = this.#leaving;
  /** what the batch dropped and the document still lists: a list is walked once for many of them */
  readonly #dropped = new Set<object>();

  /** `began`: where the drawing is not to say it */
  constructor(doc: TtDocument, began?: Began) {
    this.#doc = doc;
    this.#elements = new DocumentElements(doc).byId();
    this.began = began ?? TeamArrangement.found(doc.nodes);
  }

  /** the document as the batch has it now */
  get doc(): TtDocument {
    const dropped = this.#dropped;
    if (dropped.size > 0) {
      const doc = this.#doc;
      doc.nodes = doc.nodes.filter((x) => !dropped.has(x));
      doc.interactions = doc.interactions.filter((x) => !dropped.has(x));
      doc.flows = doc.flows.filter((x) => !dropped.has(x));
      doc.annotations = doc.annotations.filter((x) => !dropped.has(x));
      dropped.clear();
    }
    return this.#doc;
  }

  get elements(): ReadonlyMap<string, TopologyElement> {
    return this.#elements;
  }

  /** `id`: of an interaction that is there */
  interaction(id: string): InteractionShape {
    return this.#elements.get(id)!.shape as InteractionShape;
  }

  /** undefined for what is no team, or not there */
  typeOf(id: string): TeamType | undefined {
    const element = this.#elements.get(id);
    return element?.kind === "team" ? element.shape.type : undefined;
  }

  /** the ids of what the batch added and still holds */
  get fresh(): ReadonlySet<string> {
    return this.#fresh;
  }

  /** those of them that have no place yet */
  get unplaced(): ReadonlySet<string> {
    return this.#unplaced;
  }

  /** what the batch added stands where its position says */
  placed(id: string): void {
    this.#unplaced.delete(id);
  }

  /** a lane is to have another place */
  lift(id: string): void {
    this.#leaving.add(id);
  }

  /** what the topology had gets a place as what the batch adds does, a team at the size of its type */
  comeAnew(shape: TeamNode | InteractionShape | TextAnnotation): void {
    if ("type" in shape) shape.size = { ...TEAM_TYPE_SPECS[shape.type].defaultSize };
    this.#fresh.add(shape.id);
    this.#unplaced.add(shape.id);
    this.#anew.add(shape.id);
  }

  /** whether the topology had it, and it is to have a place as what the batch adds */
  isAnew(id: string): boolean {
    return this.#anew.has(id);
  }

  /** the annotations, in the document's order */
  annotations(): TextAnnotation[] {
    return this.#doc.annotations.filter((a) => this.holds(a));
  }

  /** whether an annotation is still one of the topology, not another one with its id */
  holds(annotation: TextAnnotation): boolean {
    return this.#elements.get(annotation.id)?.shape === annotation;
  }

  addTeam(id: string, type: TeamType, label: string): TeamNode {
    const size = { ...TEAM_TYPE_SPECS[type].defaultSize };
    const shape: TeamNode = { id, type, label, position: { x: 0, y: 0 }, size };
    this.#doc.nodes.push(shape);
    this.#add({ kind: "team", shape });
    return shape;
  }

  addInteraction(id: string, mode: InteractionMode): InteractionShape {
    const size = { ...INTERACTION_MODE_SPECS[mode].defaultSize };
    const shape: InteractionShape = { id, mode, position: { x: 0, y: 0 }, size };
    this.#doc.interactions.push(shape);
    this.#add({ kind: "interaction", shape });
    return shape;
  }

  addFlow(id: string, label: string): FlowShape {
    const shape: FlowShape = {
      id,
      label,
      position: { x: 0, y: 0 },
      size: { width: FLOW_SPEC.defaultSize.width, height: FLOW_HEIGHT },
    };
    this.#doc.flows.push(shape);
    this.#add({ kind: "flow", shape });
    return shape;
  }

  /** `on`: what it notes, a team, an interaction or a flow */
  addAnnotation(id: string, text: string, on?: string): TextAnnotation {
    const shape: TextAnnotation = {
      id,
      text,
      position: { x: 0, y: 0 },
      size: { ...ANNOTATION_SPEC.defaultSize },
      ...(on !== undefined ? { attachedTo: on } : {}),
    };
    this.#doc.annotations.push(shape);
    this.#add({ kind: "annotation", shape });
    return shape;
  }

  #add(element: TopologyElement): void {
    this.#elements.set(element.shape.id, element);
    this.#fresh.add(element.shape.id);
    this.#unplaced.add(element.shape.id);
  }

  drop({ shape }: TopologyElement): void {
    this.#dropped.add(shape);
    this.#elements.delete(shape.id);
    this.#fresh.delete(shape.id);
    this.#unplaced.delete(shape.id);
    this.#anew.delete(shape.id);
  }

  /** gives the topology a title; false where it has that one */
  setTitle(title: string): boolean {
    if (this.#doc.title === title) return false;
    this.#doc.title = title;
    return true;
  }
}

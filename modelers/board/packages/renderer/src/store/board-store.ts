/**
 * The board's store: the live document (document.ts) as a canvas reads and writes it. Every
 * finished gesture is ONE transaction that writes the attributes it names, so a peer's change of
 * another element, or of another attribute, stays. The store reads on every change, whatever its
 * origin (this client's gestures, a peer's, an undo, an import), and never writes by itself.
 */
import {
  decodeBoard,
  encodeBoard,
  fractionalIndexBetween,
  GROUP_PADDING,
  projectBoard,
  type BoardSnapshot,
  type BoardView,
  type Box,
  type EdgeAttrs,
  type ElementAttrs,
  type NodeAttrs,
  type NodeType,
  type Point,
  type Side,
  type Size,
} from "@miragon/board-schema-model";
import * as Y from "yjs";
import type { NoteAttrs, NoteColor } from "./actions.js";
import { type ArrowEnd, BoardLayout, type Regroup } from "./board-layout.js";
import { DocumentMaps, readSnapshot, reconcileSnapshot } from "./document.js";

/** origin of this client's board gestures: what the undo manager tracks */
export const BOARD_LOCAL = "board-local";

/**
 * origin of a change the board makes that is nobody's gesture (a model's path follows a rename):
 * the board's own change, so a host is told of it, but never on the history, so no undo takes it
 * back
 */
export const BOARD_AMEND = "board-amend";

/** some of an element's attributes; one given as `undefined` is removed from the element */
export type Patch<T> = { [K in keyof T]?: T[K] | undefined };

export interface BoardTx {
  /** a new element under a collision-safe id (newId) */
  create(id: string, attrs: ElementAttrs): void;
  /** writes every attribute named, changed or not; `undefined` removes one. A no-op on an element that is gone */
  update(id: string, attrs: Patch<NodeAttrs> | Patch<EdgeAttrs>): void;
  remove(id: string): void;
}

export const newId = (prefix: "n" | "e"): string => `${prefix}_${crypto.randomUUID().slice(0, 13)}`;

/** a fresh board document holding `seed`: the one whole-document write a board ever gets */
export function createBoardDoc(seed: BoardSnapshot | string): Y.Doc {
  const doc = new Y.Doc();
  reconcileSnapshot(
    doc,
    typeof seed === "string"
      ? decodeBoard(seed)
      : { elements: { ...seed.elements }, meta: { ...seed.meta } },
  );
  return doc;
}

export interface NewNode extends Size {
  readonly type: NodeType;
  readonly file?: string;
  readonly text?: string;
}

/**
 * The store of a board document. The document has to come from the copy of yjs this package
 * loads: the store tells its elements by `instanceof Y.Map`, and one made with another copy is
 * read as elements without attributes, with no error.
 */
export class BoardStore {
  readonly undo: Y.UndoManager;
  readonly #elements: Y.Map<Y.Map<unknown>>;
  readonly #meta: Y.Map<unknown>;
  #view: BoardView;
  readonly #listeners = new Set<() => void>();
  readonly #tx: BoardTx;
  #ended = false;

  constructor(readonly doc: Y.Doc) {
    const elements = new DocumentMaps(doc).elements();
    this.#elements = elements;
    this.#meta = new DocumentMaps(doc).meta();
    this.#view = projectBoard(readSnapshot(doc));
    this.#elements.observeDeep(this.#onChange);
    this.#meta.observe(this.#onChange);
    this.undo = new Y.UndoManager([this.#elements, this.#meta], {
      trackedOrigins: new Set([BOARD_LOCAL]),
      captureTimeout: 0,
    });
    this.#tx = {
      create(id, attrs) {
        const element = new Y.Map<unknown>();
        // filled before it is attached: no observer sees a half-written element
        for (const [key, value] of Object.entries(attrs))
          if (value !== undefined) element.set(key, value);
        elements.set(id, element);
      },
      update(id, attrs) {
        // read at write time, never kept: a peer's create of the same id orphans a kept Y.Map (live.ts:17-21)
        const element = elements.get(id);
        if (!(element instanceof Y.Map)) return;
        for (const [key, value] of Object.entries(attrs)) {
          if (value === undefined) element.delete(key);
          else element.set(key, value);
        }
      },
      remove: (id) => elements.delete(id),
    };
  }

  // every origin: this client's gestures, a peer's, an undo. It reads, and never writes
  readonly #onChange = (): void => {
    this.#view = projectBoard(readSnapshot(this.doc), this.#view);
    for (const listener of [...this.#listeners]) listener();
  };

  /** useSyncExternalStore's pair: the view keeps its identity until the document changes */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  };

  readonly getSnapshot = (): BoardView => this.#view;

  /** one gesture, one transaction, origin BOARD_LOCAL */
  gesture(run: (tx: BoardTx) => void): void {
    this.doc.transact(() => run(this.#tx), BOARD_LOCAL);
  }

  /** one change that is no gesture, one transaction, origin BOARD_AMEND: never on the history */
  amend(run: (tx: BoardTx) => void): void {
    this.doc.transact(() => run(this.#tx), BOARD_AMEND);
  }

  /** a key above every node's (bring to front, a new node) */
  zOnTop(): string {
    return fractionalIndexBetween(
      this.#view.nodes.reduce((top, node) => (node.attrs.z > top ? node.attrs.z : top), ""),
    );
  }

  /** the board's text at rest: one JSON line per element, sorted by id */
  static textOf(doc: Y.Doc): string {
    return encodeBoard(readSnapshot(doc));
  }

  /** the board file as it is at rest */
  text(): string {
    return BoardStore.textOf(this.doc);
  }

  /**
   * The board on this store was destroyed (`destroy()` of the contract factory). Reading a
   * picture's size and a host's upload both take a moment, and a board that was destroyed
   * meanwhile calls no `store` and writes no node: its document may be the host's own
   * (`liveDocument`), where a late write would reach every peer.
   */
  end(): void {
    this.#ended = true;
  }

  /** whether the board on this store was destroyed: an image that is still read or stored is given up */
  get ended(): boolean {
    return this.#ended;
  }

  destroy(): void {
    this.#elements.unobserveDeep(this.#onChange);
    this.#meta.unobserve(this.#onChange);
    this.undo.destroy();
    this.#listeners.clear();
  }

  /**
   * The end of a move or a resize, as one gesture. x AND y (and both sizes), changed or not: two
   * peers' concurrent drops then resolve to ONE peer's box, never to a mix of both (sync.md 4.2).
   */
  writeGeometry(boxes: Readonly<Record<string, Geometry>>): void {
    this.gesture((tx) => {
      for (const [id, { x, y, width, height }] of Object.entries(boxes)) {
        tx.update(id, {
          x: Math.round(x),
          y: Math.round(y),
          ...(width !== undefined && height !== undefined
            ? { width: Math.round(width), height: Math.round(height) }
            : {}),
        });
      }
    });
  }

  /** one gesture: `parent`, `x` and `y` of every node together, so no peer ever sees a half-moved node */
  writeRegroup(moves: readonly Regroup[]): void {
    if (moves.length === 0) return;
    this.gesture((tx) => {
      for (const { id, parent, x, y } of moves)
        tx.update(id, { parent, x: Math.round(x), y: Math.round(y) });
    });
  }

  /**
   * The end of a node drag (or of a run of arrow-key moves) as ONE gesture: where each moved node is
   * now (`positions`, relative to its parent as React Flow keeps them) and, for a node whose centre
   * left its group or entered one, whose it is. No peer sees the move without the membership, and
   * one undo takes back both.
   */
  writeDrop(positions: Readonly<Record<string, Point>>): void {
    const view = this.getSnapshot();
    const placed = (id: string): Point | undefined => {
      const to = positions[id];
      return to && { x: Math.round(to.x), y: Math.round(to.y) };
    };
    // the board as it will be once the positions are written: what regroup() decides on
    const moved = BoardLayout.of(view).withNodesAt(placed);
    const joins = new Map(moved.regroup(Object.keys(positions)).map((move) => [move.id, move]));
    this.gesture((tx) => {
      for (const id of Object.keys(positions)) {
        const join = joins.get(id);
        // x AND y, changed or not (writeGeometry): two peers' drops resolve to one peer's place
        if (join)
          tx.update(id, { parent: join.parent, x: Math.round(join.x), y: Math.round(join.y) });
        else tx.update(id, { ...placed(id) });
      }
    });
  }

  /**
   * Elements leave the board, as one gesture. A node that stays although its group goes (React Flow
   * keeps a node that is not deletable, and an armed model node is not) is a node of the board
   * itself from then on, at the place it has: without this its coordinates, relative to a group that
   * is gone, would be read as board coordinates and the node would jump by the group's origin.
   */
  writeRemoval(nodes: readonly string[], arrows: readonly string[]): void {
    const view = this.getSnapshot();
    const gone = new Set(nodes);
    const { boxes } = BoardLayout.of(view);
    this.gesture((tx) => {
      for (const id of arrows) tx.remove(id);
      for (const id of nodes) tx.remove(id);
      for (const node of view.nodes) {
        if (gone.has(node.id) || node.parentId === undefined || !gone.has(node.parentId)) continue;
        const box = boxes.get(node.id);
        if (box)
          tx.update(node.id, { parent: undefined, x: Math.round(box.x), y: Math.round(box.y) });
      }
    });
  }

  /**
   * A new node with its centre at `centre` (board coordinates), as one gesture. It joins the group
   * it lands in; a new group goes behind everything. Returns the new element's id.
   */
  addNode(node: NewNode, centre: Point): string {
    const layout = BoardLayout.of(this.getSnapshot());
    const { boxes } = layout;
    const group = node.type === "group" ? undefined : layout.groupAround(centre, undefined);
    const origin = group === undefined ? undefined : boxes.get(group);
    const id = newId("n");
    const attrs: NodeAttrs = {
      kind: "node",
      type: node.type,
      x: Math.round(centre.x - node.width / 2 - (origin?.x ?? 0)),
      y: Math.round(centre.y - node.height / 2 - (origin?.y ?? 0)),
      width: Math.round(node.width),
      height: Math.round(node.height),
      ...(group !== undefined ? { parent: group } : {}),
      z: node.type === "group" ? layout.zAtBottom() : this.zOnTop(),
      ...(node.file !== undefined ? { file: node.file } : {}),
      ...(node.text !== undefined ? { text: node.text } : {}),
    };
    this.gesture((tx) => tx.create(id, attrs));
    return id;
  }

  /**
   * A new group around the nodes `ids` (groups among them are left out), which become its members,
   * all in one gesture. Undefined when none of the ids is a node that can be a member.
   */
  addGroupAround(ids: readonly string[], label: string): string | undefined {
    const layout = BoardLayout.of(this.getSnapshot());
    const { view, boxes } = layout;
    const members = view.nodes.filter(
      (node) => ids.includes(node.id) && node.attrs.type !== "group",
    );
    const memberBoxes = members.flatMap((node) => boxes.get(node.id) ?? []);
    if (memberBoxes.length === 0) return undefined;
    const left = Math.min(...memberBoxes.map((box) => box.x)) - GROUP_PADDING.side;
    const top = Math.min(...memberBoxes.map((box) => box.y)) - GROUP_PADDING.top;
    const right = Math.max(...memberBoxes.map((box) => box.x + box.width)) + GROUP_PADDING.side;
    const bottom = Math.max(...memberBoxes.map((box) => box.y + box.height)) + GROUP_PADDING.side;
    const id = newId("n");
    this.gesture((tx) => {
      tx.create(id, {
        kind: "node",
        type: "group",
        x: Math.round(left),
        y: Math.round(top),
        width: Math.round(right - left),
        height: Math.round(bottom - top),
        z: layout.zAtBottom(),
        text: label,
      });
      for (const node of members) {
        const box = boxes.get(node.id);
        if (box)
          tx.update(node.id, {
            parent: id,
            x: Math.round(box.x - left),
            y: Math.round(box.y - top),
          });
      }
    });
    return id;
  }

  /** a new arrow as one element; an end without a side is drawn to the nearest one. Returns its id */
  addArrow(from: NewArrowEnd, to: NewArrowEnd): string {
    const id = newId("e");
    this.gesture((tx) =>
      tx.create(id, {
        kind: "edge",
        source: from.node,
        target: to.node,
        ...(from.side ? { sourceHandle: from.side } : {}),
        ...(to.side ? { targetHandle: to.side } : {}),
      }),
    );
    return id;
  }

  /** one end of an arrow moves to another node or side: node and handle together, in one gesture */
  reconnectArrow(id: string, end: "source" | "target", to: ArrowEnd): void {
    const patch: Partial<EdgeAttrs> =
      end === "source"
        ? { source: to.node, sourceHandle: to.side }
        : { target: to.node, targetHandle: to.side };
    this.gesture((tx) => tx.update(id, patch));
  }

  /** the text of a note or the label of a group, as one gesture */
  writeText(id: string, text: string): void {
    this.gesture((tx) => tx.update(id, { text }));
  }

  /** an arrow's label, as one gesture; an empty one is removed */
  writeArrowLabel(id: string, text: string): void {
    this.gesture((tx) => tx.update(id, { label: text === "" ? undefined : text }));
  }

  /**
   * The end of a group's resize. A member's position is relative to the frame's top-left corner:
   * when that corner moved, every member gets the opposite move in the same gesture and stays
   * where it is on the board. Then whoever the frame no longer holds leaves, and whoever it now
   * holds joins.
   */
  writeGroupResize(id: string, box: Box): void {
    const before = this.getSnapshot();
    const group = before.nodes.find((node) => node.id === id);
    if (!group) return;
    const [x, y] = [Math.round(box.x), Math.round(box.y)];
    const [dx, dy] = [x - group.attrs.x, y - group.attrs.y];
    this.gesture((tx) => {
      tx.update(id, { x, y, width: Math.round(box.width), height: Math.round(box.height) });
      if (dx === 0 && dy === 0) return;
      for (const node of before.nodes) {
        if (node.parentId === id)
          tx.update(node.id, { x: node.attrs.x - dx, y: node.attrs.y - dy });
      }
    });
    const after = this.getSnapshot();
    const others = after.nodes.filter((node) => node.attrs.type !== "group").map((node) => node.id);
    // only what concerns THIS frame: a node lying in another group it never joined stays as it is
    this.writeRegroup(
      BoardLayout.of(after)
        .regroup(others)
        .filter(
          (move) =>
            move.parent === id || after.nodes.find((node) => node.id === move.id)?.parentId === id,
        ),
    );
  }

  /**
   * The model of `id` was renamed or moved: the node names it by its path, so it follows. Nobody's
   * gesture, so not on the history: an undo would send the node to a path that is gone
   */
  relocate(id: string, file: string): void {
    this.amend((tx) => tx.update(id, { file }));
  }

  /**
   * Every image node whose file moved (`to`, by the old path) takes the new path, one change per
   * node, none on the history. Read before the first write: a file that moved to where another one
   * was moves once
   */
  relocateImages(to: ReadonlyMap<string, string>): void {
    const images = this.getSnapshot().nodes.filter((node) => node.attrs.type === "image");
    for (const { id, attrs } of images) {
      const next = attrs.file === undefined ? undefined : to.get(attrs.file);
      if (next !== undefined) this.relocate(id, next);
    }
  }

  /** a note's ground; "plain" is the card and is not written */
  writeNoteColor(id: string, color: NoteColor): void {
    const patch: Partial<NoteAttrs> = { color: color === "plain" ? undefined : color };
    this.gesture((tx) => tx.update(id, patch));
  }
}

/** an end of a new arrow: the node, and the side it is drawn to, if one was named */
interface NewArrowEnd {
  readonly node: string;
  readonly side?: Side | undefined;
}

/** where a node ended up: a move names its position, a resize its size too */
export interface Geometry {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

/**
 * What a board is made of. A board is a canvas of a repository's own files: models shown in
 * place, images, notes, groups, and arrows between them. It stores WHERE a file sits, never what
 * is in it: a model node holds the path of its model and nothing else.
 */

/** a point in board coordinates, or on screen where a function says so */
export interface Point {
  readonly x: number;
  readonly y: number;
}

/** an element's box in board coordinates */
export interface Box {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** a node's width and height in board coordinates */
export interface Size {
  readonly width: number;
  readonly height: number;
}

export const NODE_TYPES = ["model", "text", "image", "group"] as const;
export type NodeType = (typeof NODE_TYPES)[number];

/** the four sides of a node an arrow can leave or reach */
export const SIDES = ["top", "right", "bottom", "left"] as const;
export type Side = (typeof SIDES)[number];

// type aliases, not interfaces: an alias fits a snapshot's Record<string, unknown> as it is
export type NodeAttrs = {
  readonly kind: "node";
  readonly type: NodeType;
  /** relative to `parent` where set, else board coordinates; integers */
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  /** element id of a group node */
  readonly parent?: string;
  /** fractional index (fractionalIndexBetween): plain string order, ties broken by element id */
  readonly z: string;
  /** model, image: repository-relative path of the file */
  readonly file?: string;
  /** text: Markdown; group: its label */
  readonly text?: string;
};

export type EdgeAttrs = {
  readonly kind: "edge";
  readonly source: string;
  readonly target: string;
  readonly sourceHandle?: Side;
  readonly targetHandle?: Side;
  readonly label?: string;
};

export type ElementAttrs = NodeAttrs | EdgeAttrs;

/**
 * A whole board as plain data: element id to its attributes (the id is not repeated inside
 * them) and the document's own values (the title). Attributes and element kinds a build does
 * not know are kept as they are: they stay in the document, off the canvas, and are written back.
 */
export interface BoardSnapshot {
  readonly elements: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  readonly meta: Readonly<Record<string, unknown>>;
}

export interface BoardNode {
  readonly id: string;
  readonly attrs: NodeAttrs;
  /** `attrs.parent` where that element exists, is a node and closes no cycle */
  readonly parentId: string | undefined;
}

export interface BoardEdge {
  readonly id: string;
  readonly attrs: EdgeAttrs;
}

/** a board as a canvas draws it */
export interface BoardView {
  /** in z order, every parent before its children */
  readonly nodes: readonly BoardNode[];
  readonly edges: readonly BoardEdge[];
  readonly meta: Readonly<Record<string, unknown>>;
}

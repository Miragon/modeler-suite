import type { Point } from "./types.js";

/**
 * Live presence as an IDE host carries it between an editor and the room of its document: designIQ's
 * VS Code extension today (`design-iq-api.d.ts`, vendored in `./vscode/extension` as `DesignIq`).
 * The shapes are structural, so designIQ's `Peer` and the board renderer's `BoardPeer` fit them.
 */

/** What an editor shares: its selection as the model's own element ids, and its pointer if it tracks one. */
export interface PresenceCanvas {
  readonly selection: readonly string[];
  /** In the diagram coordinates of the root view; `null` or absent when the editor tracks no pointer. */
  readonly cursor?: Point | null | undefined;
}

/** Who a peer is. Untrusted: a host sanitizes, and so does whoever draws it. */
export interface PresenceUser {
  name: string;
  /** A hex colour, the same for one person in every client. */
  color: string;
  /** designIQ's palette slot of the colour, for a variant of its hue in another theme. */
  colorSlot?: number | null | undefined;
  /** `"agent"` for an AI client, drawn dashed. */
  kind?: string | undefined;
}

/** Another client in the room. */
export interface PresencePeer {
  /** A key, unique within one delivery. */
  clientId: number;
  user: PresenceUser;
  /** Absent while the peer has published nothing. */
  canvas?: { cursor: Point | null; selection: string[] } | undefined;
}

/**
 * The room as an editor sees it: the shape of designIQ's `PresenceSurface` and of the board
 * renderer's `BoardPresence`, so a host hands the same object to either.
 */
export interface PresenceSurface {
  /** This editor's selection and pointer, or `null`: not here. */
  setLocal(canvas: PresenceCanvas | null): void;
  /** Calls back at once with the current peers, then on every change; returns the unsubscribe. */
  onRemote(listener: (peers: PresencePeer[]) => void): () => void;
}

/** The ids an editor publishes and draws per peer at most, designIQ's cap. */
export const PRESENCE_MAX_SELECTION = 50;

/** A peer's name as a label: cleaned, cut to 24 UTF-16 units, `"?"` when nothing is left. */
export function presenceLabel(name: unknown): string {
  if (typeof name !== "string") return "?";
  // C0 controls, DEL, backslash and double quote: what designIQ strips from a name, too
  const isShown = (character: string): boolean => {
    const code = character.charCodeAt(0);
    return code > 0x1f && code !== 0x7f && character !== "\\" && character !== '"';
  };
  const clean = [...name].filter(isShown).join("").trim();
  return clean === "" ? "?" : clean.slice(0, 24);
}

const HEX_COLOR = /^#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;

/** A peer's colour if it is a hex colour, else `undefined` (the drawing's neutral). */
export function presenceColor(color: unknown): string | undefined {
  return typeof color === "string" && HEX_COLOR.test(color) ? color : undefined;
}

/**
 * What a page sent as its canvas, as plain data: `null` for anything that is not an object with a
 * `selection` array, the selection's strings up to `PRESENCE_MAX_SELECTION`, the pointer only when
 * both coordinates are finite numbers.
 */
export function presenceCanvasOf(value: unknown): { selection: string[]; cursor?: Point } | null {
  if (typeof value !== "object" || value === null) return null;
  const { selection, cursor } = value as Record<string, unknown>;
  if (!Array.isArray(selection)) return null;
  const isFinitePoint = (point: unknown): point is Point => {
    if (typeof point !== "object" || point === null) return false;
    const { x, y } = point as Record<string, unknown>;
    return (
      typeof x === "number" && Number.isFinite(x) && typeof y === "number" && Number.isFinite(y)
    );
  };
  const ids = [
    ...new Set(selection.filter((id): id is string => typeof id === "string" && id !== "")),
  ].slice(0, PRESENCE_MAX_SELECTION);
  return isFinitePoint(cursor)
    ? { selection: ids, cursor: { x: cursor.x, y: cursor.y } }
    : { selection: ids };
}

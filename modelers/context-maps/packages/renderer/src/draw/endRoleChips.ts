import type { Point } from "diagram-js/lib/util/Types";
import { FONT } from "./styles.js";

const PAD = 4;
const LETTER_DISTANCE = 11;
const CHARACTER_WIDTH = FONT.small * 0.64;

/**
 * Where the role chips at a relationship's end sit (the OHS/PL/ACL/CF badges next to the direction
 * letter). The renderer draws them and the validation markers anchor to their bottom-right corner,
 * so both read this one layout and never drift apart.
 */
export class EndRoleChips {
  /** The parent box around all chips of this end. */
  readonly box: { x: number; y: number; width: number; height: number };
  readonly center: Point;
  readonly chipWidths: readonly number[];
  readonly chipHeight = FONT.small + 6;
  readonly innerWidth: number;
  readonly gap = 3;

  private constructor(endpoint: Point, toward: Point, direction: string, roles: readonly string[]) {
    const dx = toward.x - endpoint.x;
    const dy = toward.y - endpoint.y;
    const length = Math.hypot(dx, dy) || 1;
    this.chipWidths = roles.map((role) => role.length * CHARACTER_WIDTH + 12);
    this.innerWidth = this.chipWidths.reduce((a, b) => a + b, 0) + this.gap * (roles.length - 1);
    const width = this.innerWidth + PAD * 2;
    const height = this.chipHeight + PAD * 2;
    const distance = LETTER_DISTANCE + (direction.length * CHARACTER_WIDTH) / 2 + 8 + width / 2;
    this.center = {
      x: endpoint.x + (dx / length) * distance,
      y: endpoint.y + (dy / length) * distance,
    };
    this.box = {
      x: this.center.x - width / 2,
      y: this.center.y - height / 2,
      width,
      height,
    };
  }

  /** The chips at `endpoint`, on the line toward `toward`; null for an end without roles. */
  static at(
    endpoint: Point,
    toward: Point,
    direction: string,
    roles: readonly string[],
  ): EndRoleChips | null {
    return roles.length === 0 ? null : new EndRoleChips(endpoint, toward, direction, roles);
  }
}

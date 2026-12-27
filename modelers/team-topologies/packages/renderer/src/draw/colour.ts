/**
 * Colour arithmetic for the notation: hex parsing, WCAG contrast and the interaction fills mixed
 * over white.
 */

import { Colour as WcagColour } from "@miragon/modeler-diagram-js";
import { INTERACTION_MODE_SPECS } from "@miragon/team-topologies-schema-model";
import type { TtInteraction } from "../model/index.js";
import { MIRAGON, PREMIXED_INTERACTION_FILLS } from "../theme/index.js";

type Rgb = readonly [number, number, number];

export interface InteractionPaint {
  fill: string;
  fillOpacity: number;
}

/** An opaque hex colour of the notation: WCAG contrast and the interaction fills mixed over white. */
export class Colour {
  readonly #rgb: Rgb;

  private constructor(rgb: Rgb) {
    this.#rgb = rgb;
  }

  /** `#rgb` or `#rrggbb`; `undefined` for anything else. */
  static ofHex(colour: unknown): Colour | undefined {
    if (typeof colour !== "string") return undefined;
    const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(colour.trim());
    if (!match) return undefined;
    const hex =
      match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join("") : match[1];
    const channel = (offset: number) => parseInt(hex.slice(offset, offset + 2), 16);
    return new Colour([channel(0), channel(2), channel(4)]);
  }

  /**
   * `fill` at `opacity` over white, as one opaque colour, or `undefined` for a value that is not a hex
   * colour. Guide §10.6 draws notation fills that use opacity premixed like this: translucent over a
   * dark canvas, they would turn into a tinted tone.
   */
  static premixOverWhite(fill: string, opacity: number): string | undefined {
    const colour = Colour.ofHex(fill);
    const paper = Colour.ofHex(MIRAGON.weiss);
    if (!colour || !paper) return undefined;
    return colour.#blendOver(paper, opacity).#hex();
  }

  /**
   * The mode's premixed fill or its own premixed at the mode's opacity; a fill that is not hex keeps
   * the opacity, since a host can import without validating.
   */
  static interactionPaint(interaction: Pick<TtInteraction, "mode" | "fill">): InteractionPaint {
    const spec = INTERACTION_MODE_SPECS[interaction.mode] ?? INTERACTION_MODE_SPECS.collaboration;
    if (interaction.fill === undefined) {
      return { fill: PREMIXED_INTERACTION_FILLS[spec.mode], fillOpacity: 1 };
    }
    const premixed = Colour.premixOverWhite(interaction.fill, spec.opacity);
    return premixed
      ? { fill: premixed, fillOpacity: 1 }
      : { fill: interaction.fill, fillOpacity: spec.opacity };
  }

  /** The WCAG 2 contrast ratio, 1 to 21. */
  contrastWith(other: Colour): number {
    return WcagColour.ofChannels(...this.#rgb).contrastWith(WcagColour.ofChannels(...other.#rgb));
  }

  #hex(): string {
    return `#${this.#rgb.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`.toUpperCase();
  }

  #blendOver(backdrop: Colour, opacity: number): Colour {
    const mix = (index: 0 | 1 | 2) =>
      Math.round(this.#rgb[index] * opacity + backdrop.#rgb[index] * (1 - opacity));
    return new Colour([mix(0), mix(1), mix(2)]);
  }
}

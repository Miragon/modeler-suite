import { Colour as WcagColour } from "@miragon/modeler-diagram-js";
import { SELF_SET_TEXT } from "./styles.js";

/** An opaque `#rgb` or `#rrggbb`, the hex forms a C4 style carries. */
const OPAQUE_HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6})$/i;

/** A colour value of a C4 style, as the author wrote it. */
export class Colour {
  readonly #value: string;

  constructor(value: string) {
    this.#value = value;
  }

  #opaqueHex(): WcagColour | undefined {
    const trimmed = this.#value.trim();
    return OPAQUE_HEX.test(trimmed) ? WcagColour.ofHex(trimmed) : undefined;
  }

  /** The WCAG 2.1 contrast ratio to `other`; undefined when one value is no opaque hex colour. */
  contrastWith(other: string): number | undefined {
    const firstColour = this.#opaqueHex();
    const secondColour = new Colour(other).#opaqueHex();
    return firstColour && secondColour ? firstColour.contrastWith(secondColour) : undefined;
  }

  /** Black or white, whichever has more contrast on this colour as a fill (guide §10.6). */
  readableText(): string {
    const onDark = new Colour(SELF_SET_TEXT.light).contrastWith(this.#value) ?? 0;
    const onLight =
      new Colour(SELF_SET_TEXT.dark).contrastWith(this.#value) ?? Number.POSITIVE_INFINITY;
    return onDark > onLight ? SELF_SET_TEXT.light : SELF_SET_TEXT.dark;
  }
}

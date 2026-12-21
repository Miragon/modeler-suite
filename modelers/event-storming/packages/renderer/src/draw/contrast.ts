import { readableTextOn } from "@miragon/modeler-diagram-js";
import { MIRAGON } from "../theme/index.js";

const STICKY_TEXT = { ground: MIRAGON.grau, dark: MIRAGON.schwarz, light: MIRAGON.weiss } as const;

/** A sticky's fill, and the colour of the text on it. */
export class StickyFill {
  readonly #fill: string;

  constructor(fill: string) {
    this.#fill = fill;
  }

  /**
   * Text colour on a sticky's fill (guide §10.6): `schwarz` or `weiss`, whichever contrasts more
   * with the fill, so a fill the user picks keeps its text readable. A translucent fill counts as
   * it shows over the canvas ground; a fill the renderer cannot read keeps `schwarz`.
   */
  textColor(): typeof MIRAGON.schwarz | typeof MIRAGON.weiss {
    return readableTextOn(this.#fill, STICKY_TEXT);
  }
}

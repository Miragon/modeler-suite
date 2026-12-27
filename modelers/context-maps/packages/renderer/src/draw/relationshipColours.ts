import { MARK_COLORS, type RelationshipPatternSpec } from "@miragon/context-maps-schema-model";
import { ContextColours } from "./contextColours.js";
import { INK, NEUTRAL_STROKE, PAPER } from "./styles.js";

/** The colours of a relationship's marks: one token, a role (`OHS`) or a direction letter (`U`). */
export class RelationshipColours {
  /** Only the notation's own tokens have a colour, not the keys every object inherits (`toString`). */
  readonly #mark: string | undefined;

  constructor(token: string) {
    this.#mark = Object.hasOwn(MARK_COLORS, token) ? MARK_COLORS[token] : undefined;
  }

  markFill(): string {
    return this.#mark ?? NEUTRAL_STROKE;
  }

  /** A marker's text is schwarz or weiss, whichever has more contrast on its fill (guide §10.6). */
  markText(): string {
    return ContextColours.readableText(this.markFill());
  }

  directionLetter(): string {
    return this.#mark ?? INK;
  }

  /** Schwarz on paper: the lighter pattern strokes stay below 4.5:1 as text. */
  static patternChip(spec: Pick<RelationshipPatternSpec, "stroke">): {
    fill: string;
    text: string;
    border: string;
  } {
    return { fill: PAPER, text: INK, border: spec.stroke };
  }
}

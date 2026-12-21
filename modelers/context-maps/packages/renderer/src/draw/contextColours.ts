import { SUBDOMAIN_TYPE_SPECS } from "@miragon/context-maps-schema-model";
import { readableTextOn } from "@miragon/modeler-diagram-js";
import type { CmContext } from "../model/index.js";
import { MIRAGON } from "../theme/index.js";
import { INK, INK_SOFT, NEUTRAL_FILL, NEUTRAL_STROKE } from "./styles.js";

type ContextColouring = Pick<CmContext, "subdomainType" | "fill" | "stroke">;

/**
 * The colours a bounded context draws in: the notation's for its subdomain type, the author's
 * `fill` and `stroke` where set, and text that stays readable on either (guide §10.6).
 */
export class ContextColours {
  private constructor(private readonly context: ContextColouring) {}

  static of(context: ContextColouring): ContextColours {
    return new ContextColours(context);
  }

  fill(): string {
    return this.context.fill ?? this.#spec()?.fill ?? NEUTRAL_FILL;
  }

  stroke(): string {
    return this.context.stroke ?? this.#spec()?.stroke ?? NEUTRAL_STROKE;
  }

  /** The context's name, on whatever fill it has. */
  name(): string {
    return ContextColours.readableText(this.fill());
  }

  /** Quiet on the notation's fills, where it keeps 4.5:1; black or white on the author's. */
  team(): string {
    return this.context.fill ? ContextColours.readableText(this.context.fill) : INK_SOFT;
  }

  /** Like the team caption: the type's stroke stays below 3:1 on its fill. */
  badge(): string {
    return this.team();
  }

  #spec() {
    return this.context.subdomainType
      ? SUBDOMAIN_TYPE_SPECS[this.context.subdomainType]
      : undefined;
  }

  /** Text on `fill` is schwarz or weiss, whichever has more contrast (guide §10.6). */
  static readableText(fill: string): string {
    return readableTextOn(fill, { ground: MIRAGON.weiss, dark: INK, light: MIRAGON.weiss });
  }
}

import {
  RELATIONSHIP_PATTERN_SPECS,
  SUBDOMAIN_TYPE_SPECS,
} from "@miragon/context-maps-schema-model";
import type {
  DownstreamRole,
  RelationshipPattern,
  RelationshipPatternSpec,
  SubdomainType,
  SubdomainTypeSpec,
  UpstreamRole,
} from "@miragon/context-maps-schema-model";
import { MarkupWriter, type Markup } from "@miragon/modeler-diagram-js";
import { ContextColours } from "./contextColours.js";
import { RelationshipColours } from "./relationshipColours.js";
import { FONT, NEUTRAL_FILL, NEUTRAL_STROKE } from "./styles.js";
import { HAND_PATH, STAR_PATH, type GlyphPlacement } from "./subdomainGlyphs.js";

const ICON_SIZE = 24;
const BARE_GLYPH_SIZE = 18;
const DEFAULT_PATTERN: RelationshipPattern = "upstream-downstream";

/** No (or unknown) type → the neutral box an unclassified context gets on the canvas. */
export function contextIconSvg(type?: SubdomainType): string {
  return new PaletteIcons().context(type);
}

/**
 * The bare subdomain glyph (star / hand / dotted circle) without the box, for legend rows. With no box
 * around it, it keeps the type's outline colour as its colour cue; each outline holds 3:1.
 */
export function subdomainIconSvg(type: SubdomainType, size = BARE_GLYPH_SIZE): string {
  return new PaletteIcons().subdomain(type, size);
}

/** The same coloured role chip (OHS/PL/ACL/CF) the canvas draws at relationship ends. */
export function roleChipSvg(role: UpstreamRole | DownstreamRole): string {
  return new PaletteIcons().roleChip(role);
}

export function relationshipIconSvg(
  pattern: RelationshipPattern = DEFAULT_PATTERN,
  size = ICON_SIZE,
): string {
  return new PaletteIcons().relationship(pattern, size);
}

/** The canvas's shapes as markup, for any value a host hands in, also an unknown one. */
class PaletteIcons {
  readonly #markup = new MarkupWriter();

  static #subdomainSpec(type: SubdomainType | undefined): SubdomainTypeSpec | undefined {
    return type !== undefined && Object.hasOwn(SUBDOMAIN_TYPE_SPECS, type)
      ? SUBDOMAIN_TYPE_SPECS[type]
      : undefined;
  }

  static #patternSpec(pattern: RelationshipPattern): RelationshipPatternSpec {
    return RELATIONSHIP_PATTERN_SPECS[
      Object.hasOwn(RELATIONSHIP_PATTERN_SPECS, pattern) ? pattern : DEFAULT_PATTERN
    ];
  }

  static #iconSize(size: unknown, fallback: number): number {
    return typeof size === "number" && Number.isFinite(size) && size > 0 ? size : fallback;
  }

  #svg(size: number, viewBox: string, ...children: Markup[]): string {
    return this.#markup.element(
      "svg",
      { class: "cm-palette-svg", width: size, height: size, viewBox, "aria-hidden": "true" },
      ...children,
    );
  }

  #contextBox(fill: string, stroke: string): Markup {
    return this.#markup.element("rect", {
      x: 2,
      y: 4,
      width: 22,
      height: 18,
      rx: 3.5,
      fill,
      stroke,
      "stroke-width": 1.5,
    });
  }

  #subdomainGlyph(type: SubdomainType, { cx, cy, size, colour: color }: GlyphPlacement): Markup {
    if (type === "generic") {
      return this.#markup.element("circle", {
        cx,
        cy,
        r: size / 2 - 0.5,
        fill: "none",
        stroke: color,
        "stroke-width": 1.4,
        "stroke-dasharray": "1.8 1.8",
      });
    }
    const scale = size / 24;
    const rotation = type === "supporting" ? " rotate(90 12 12)" : "";
    return this.#markup.element("path", {
      d: type === "core" ? STAR_PATH : HAND_PATH,
      fill: color,
      transform: `translate(${cx - 12 * scale} ${cy - 12 * scale}) scale(${scale})${rotation}`,
    });
  }

  context(type?: SubdomainType): string {
    const spec = PaletteIcons.#subdomainSpec(type);
    if (!spec)
      return this.#svg(ICON_SIZE, "0 0 26 26", this.#contextBox(NEUTRAL_FILL, NEUTRAL_STROKE));
    return this.#svg(
      ICON_SIZE,
      "0 0 26 26",
      this.#contextBox(spec.fill, spec.stroke),
      this.#subdomainGlyph(spec.type, {
        cx: 13,
        cy: 13,
        size: 12,
        colour: ContextColours.of({ subdomainType: spec.type }).badge(),
      }),
    );
  }

  subdomain(type: SubdomainType, size = BARE_GLYPH_SIZE): string {
    const spec = PaletteIcons.#subdomainSpec(type);
    const glyph =
      !spec || spec.type === "generic"
        ? this.#markup.element("circle", {
            cx: 12,
            cy: 12,
            r: 9,
            fill: "none",
            stroke: spec?.stroke ?? NEUTRAL_STROKE,
            "stroke-width": 1.8,
            "stroke-dasharray": "2.4 2.4",
          })
        : this.#markup.element("path", {
            d: spec.type === "core" ? STAR_PATH : HAND_PATH,
            fill: spec.stroke,
          });
    return this.#svg(PaletteIcons.#iconSize(size, BARE_GLYPH_SIZE), "0 0 24 24", glyph);
  }

  roleChip(role: UpstreamRole | DownstreamRole): string {
    return this.#svg(
      ICON_SIZE,
      "0 0 26 26",
      this.#markup.element("rect", {
        x: 1,
        y: 6.5,
        width: 24,
        height: 13,
        rx: 3,
        fill: new RelationshipColours(role).markFill(),
      }),
      this.#markup.element(
        "text",
        {
          x: 13,
          y: 16.4,
          "text-anchor": "middle",
          "font-size": 9.5,
          "font-weight": 700,
          fill: new RelationshipColours(role).markText(),
          "font-family": FONT.family,
        },
        this.#markup.text(role),
      ),
    );
  }

  relationship(pattern: RelationshipPattern = DEFAULT_PATTERN, size = ICON_SIZE): string {
    const spec = PaletteIcons.#patternSpec(pattern);
    const lineEnd = (cx: number) =>
      this.#markup.element("circle", {
        cx,
        cy: 13,
        r: 2.5,
        fill: spec.stroke,
        stroke: "none",
      });
    return this.#svg(
      PaletteIcons.#iconSize(size, ICON_SIZE),
      "0 0 26 26",
      this.#markup.element(
        "g",
        {
          stroke: spec.stroke,
          "stroke-width": Math.min(spec.strokeWidth, 2.6),
          "stroke-linecap": "round",
        },
        lineEnd(5),
        this.#markup.element("line", {
          x1: 7,
          y1: 13,
          x2: 19,
          y2: 13,
          "stroke-dasharray": spec.dash || undefined,
        }),
        lineEnd(21),
      ),
    );
  }
}

import type {
  LineStyle,
  ResolvedBoundaryStyle,
  ResolvedElementStyle,
  ResolvedRelationshipStyle,
  ShapeName,
} from "@miragon/c4-schema-model";
import { TextLayout } from "./elementTextLayout.js";
import { LinePath } from "./lines.js";
import { PREVIEW_MARKUP, type Markup, type MarkupAttributes } from "./markup.js";
import { ShapeGeometry, PREVIEW_PROPORTIONS, type ShapeParts } from "./shapes.js";
import { Paints, ROLE_LIGHT, type Paint } from "./styles.js";

/** Guide §11: notation previews in palette and legend are 24 px (WYSIWYG). */
export const PREVIEW_SIZE = 24;
const PREVIEW_STROKE = 1.5;

type ElementLook = Pick<ResolvedElementStyle, "fill" | "stroke" | "text" | "border">;

/** The markup of one 24 px preview: its view box, and how many view box units one pixel is. */
class PreviewMarkup {
  readonly #viewBox: string;
  readonly #unit: number;

  constructor(viewBox: string, unit = 1) {
    this.#viewBox = viewBox;
    this.#unit = unit;
  }

  /** Fill and stroke as attributes, each role also as its class (SPEC 6.4: never one without the other). */
  static painted(
    fill: Paint | "none",
    stroke: Paint | undefined,
    extra: MarkupAttributes = {},
  ): MarkupAttributes {
    const classes: string[] = [];
    const attributes: Record<string, string | number | undefined> = { ...extra };
    if (fill === "none") attributes.fill = "none";
    else if ("colour" in fill) attributes.fill = fill.colour;
    else {
      classes.push(fill.role);
      attributes.fill = ROLE_LIGHT[fill.role].value;
    }
    if (stroke && "colour" in stroke) attributes.stroke = stroke.colour;
    else if (stroke) {
      classes.push(stroke.role);
      attributes.stroke = ROLE_LIGHT[stroke.role].value;
    }
    return classes.length > 0 ? { class: classes.join(" "), ...attributes } : attributes;
  }

  svg(...children: readonly Markup[]): Markup {
    return PREVIEW_MARKUP.element(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: PREVIEW_SIZE,
        height: PREVIEW_SIZE,
        viewBox: this.#viewBox,
        "aria-hidden": "true",
        focusable: "false",
      },
      ...children,
    );
  }

  dash(line: LineStyle): string | undefined {
    if (line === "solid") return undefined;
    const [dash, gap] = line === "dotted" ? [1, 2] : [3, 2];
    return `${dash * this.#unit} ${gap * this.#unit}`;
  }

  static #rounded(value: number): string {
    return String(Math.round(value * 100) / 100);
  }

  /**
   * A person at 24 px: the canvas's head overlaps the body, which reads as one blob at this size, so
   * the miniature leaves a neck gap and rounds the body's top corners into shoulders.
   */
  static personPreviewParts(width: number, height: number): ShapeParts {
    const side = Math.min(width, height);
    const headRadius = side * 0.185;
    const bodyTop = side * 0.52;
    const shoulder = side * 0.3;
    const foot = side * 0.11;
    const bottom = height;
    const arc = (radius: number, x: number, y: number) =>
      `A${PreviewMarkup.#rounded(radius)},${PreviewMarkup.#rounded(radius)} 0 0 1 ${PreviewMarkup.#rounded(x)},${PreviewMarkup.#rounded(y)}`;
    const body =
      `M0,${PreviewMarkup.#rounded(bodyTop + shoulder)}${arc(shoulder, shoulder, bodyTop)}` +
      `H${PreviewMarkup.#rounded(width - shoulder)}${arc(shoulder, width, bodyTop + shoulder)}` +
      `V${PreviewMarkup.#rounded(bottom - foot)}${arc(foot, width - foot, bottom)}` +
      `H${PreviewMarkup.#rounded(foot)}${arc(foot, 0, bottom - foot)}Z`;
    return {
      bodies: [
        body,
        ShapeGeometry.ellipsePath(width / 2, headRadius + side * 0.02, headRadius, headRadius),
      ],
      details: [],
      marks: [],
    };
  }
}

/**
 * A 24 px miniature of a shape in its look (SPEC 5.1, 6.6): the canvas's outline and inner lines,
 * scaled from the shape's default proportions, without text. Without a look: the default look.
 */
export function shapePreviewSvg(shape: ShapeName, look?: ElementLook): Markup {
  const drawn = ShapeGeometry.drawnShape(shape);
  const { width, height } = PREVIEW_PROPORTIONS[drawn];
  const unit = Math.max(width, height) / PREVIEW_SIZE;
  const margin = PREVIEW_STROKE * unit;
  const parts =
    drawn === "Person"
      ? PreviewMarkup.personPreviewParts(width, height)
      : new ShapeGeometry(drawn).shapeParts({ x: 0, y: 0, width, height });
  const fill = Paints.of(look?.fill, "cd-c-fill-plot");
  const stroke = Paints.of(look?.stroke, "cd-c-stroke-text");
  const detail = Paints.of(
    look ? TextLayout.selfSetTextColour(look) : undefined,
    "cd-c-stroke-text",
  );
  const strokeWidth = PREVIEW_STROKE * unit;
  const markup = new PreviewMarkup(
    `${-margin} ${-margin} ${width + 2 * margin} ${height + 2 * margin}`,
    unit,
  );
  return markup.svg(
    ...parts.bodies.map((d) =>
      PREVIEW_MARKUP.element(
        "path",
        PreviewMarkup.painted(fill, stroke, {
          d,
          "stroke-width": strokeWidth,
          "stroke-dasharray": markup.dash(look?.border ?? "solid"),
          "stroke-linejoin": "round",
        }),
      ),
    ),
    ...parts.details.map((d) =>
      PREVIEW_MARKUP.element(
        "path",
        PreviewMarkup.painted("none", detail, { d, "stroke-width": strokeWidth / 1.5 }),
      ),
    ),
  );
}

/** A boundary's frame: dashed, no fill unless a style sets one. */
export function boundaryPreviewSvg(
  style?: Pick<ResolvedBoundaryStyle, "fill" | "stroke" | "border">,
): Markup {
  const markup = new PreviewMarkup(`0 0 ${PREVIEW_SIZE} ${PREVIEW_SIZE}`);
  return markup.svg(
    PREVIEW_MARKUP.element(
      "path",
      PreviewMarkup.painted(
        style?.fill === undefined ? "none" : { colour: style.fill },
        Paints.of(style?.stroke, "cd-c-stroke-kontur"),
        {
          d: ShapeGeometry.rectanglePath({ x: 2, y: 5, width: 20, height: 14 }, 2),
          "stroke-width": PREVIEW_STROKE,
          "stroke-dasharray": markup.dash(style?.border ?? "dashed"),
        },
      ),
    ),
  );
}

/** A group's dotted frame. */
export function groupPreviewSvg(): Markup {
  return new PreviewMarkup(`0 0 ${PREVIEW_SIZE} ${PREVIEW_SIZE}`).svg(
    PREVIEW_MARKUP.element(
      "path",
      PreviewMarkup.painted(
        "none",
        { role: "cd-c-stroke-kontur" },
        {
          d: ShapeGeometry.rectanglePath({ x: 2, y: 5, width: 20, height: 14 }, 3),
          "stroke-width": 1.5,
          "stroke-dasharray": "1.5 2.5",
        },
      ),
    ),
  );
}

/** A relationship's line and open chevron in its look. */
export function relationshipPreviewSvg(
  style?: Pick<ResolvedRelationshipStyle, "stroke" | "line">,
): Markup {
  const stroke = Paints.of(style?.stroke, "cd-c-stroke-kontur");
  const line = [
    { x: 2, y: 12 },
    { x: 21, y: 12 },
  ];
  const chevron = new LinePath(line).chevron();
  const markup = new PreviewMarkup(`0 0 ${PREVIEW_SIZE} ${PREVIEW_SIZE}`);
  return markup.svg(
    PREVIEW_MARKUP.element(
      "path",
      PreviewMarkup.painted("none", stroke, {
        d: new LinePath(line).polyline(),
        "stroke-width": PREVIEW_STROKE,
        "stroke-dasharray": markup.dash(style?.line ?? "dashed"),
      }),
    ),
    ...(chevron
      ? [
          PREVIEW_MARKUP.element(
            "path",
            PreviewMarkup.painted("none", stroke, {
              d: chevron,
              transform: "translate(21 12) scale(0.6) translate(-21 -12)",
              "stroke-width": PREVIEW_STROKE / 0.6,
              "stroke-linecap": "round",
              "stroke-linejoin": "round",
            }),
          ),
        ]
      : []),
  );
}

import { Colour, LazyCanvasContext } from "@miragon/modeler-diagram-js";
import { COLORS, LABEL_ON_FILL } from "./styles.js";

type Rgba = readonly [red: number, green: number, blue: number, alpha: number];

type Rgb = readonly [red: number, green: number, blue: number];

export interface ShapeColors {
  fill: string;
  label: string;
  /** Opaque: a translucent halo would tint the fill a second time around every glyph. */
  halo: string;
}

/** A label line that runs past its shape stands on the surround (guide §10.1). */
export const SURROUND_LABEL = { label: COLORS.ink, halo: COLORS.surround } as const;

/** Each colour value as the browser reads it, read once: drawing asks for the same few again and again. */
class ColourReadings {
  readonly #readings = new Map<string, Rgba | undefined>();
  readonly #canvas = new LazyCanvasContext();

  of(value: string): Rgba | undefined {
    if (!this.#readings.has(value)) this.#readings.set(value, this.#browserColor(value));
    return this.#readings.get(value);
  }

  #browserColor(value: string): Rgba | undefined {
    const context = this.#canvas.get();
    if (!context) return ColourReadings.parseColor(value);
    const canonical = ColourReadings.#canonicalColor(context, value);
    if (canonical === undefined) return undefined;
    return ColourReadings.parseColor(canonical) ?? ColourReadings.#paintedColor(context, canonical);
  }

  /**
   * The browser's reading of a CSS colour. A rejected value leaves `fillStyle` unchanged, so two
   * runs from different starting colours tell a colour from anything else.
   */
  static #canonicalColor(context: CanvasRenderingContext2D, value: string): string | undefined {
    context.fillStyle = COLORS.ink;
    context.fillStyle = value;
    const fromInk = String(context.fillStyle);
    context.fillStyle = COLORS.fill;
    context.fillStyle = value;
    return String(context.fillStyle) === fromInk ? fromInk : undefined;
  }

  /** A colour in a syntax newer than `rgb()`, read from one pixel painted in it. */
  static #paintedColor(context: CanvasRenderingContext2D, value: string): Rgba {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = value;
    context.fillRect(0, 0, 1, 1);
    const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
    context.clearRect(0, 0, 1, 1);
    return [red, green, blue, Number((alpha / 255).toFixed(3))];
  }

  static parseColor(value: string): Rgba | undefined {
    const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.exec(value.trim())?.[1];
    if (hex) {
      const digits = hex.length <= 4 ? [...hex].map((digit) => digit + digit).join("") : hex;
      const channel = (index: number) => parseInt(digits.slice(index * 2, index * 2 + 2), 16);
      return [channel(0), channel(1), channel(2), digits.length === 8 ? channel(3) / 255 : 1];
    }
    const rgba = /^rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([\d.]+)\s*)?\)$/i.exec(
      value.trim(),
    );
    if (rgba) {
      const [, red, green, blue, alpha] = rgba;
      return [Number(red), Number(green), Number(blue), alpha === undefined ? 1 : Number(alpha)];
    }
    return undefined;
  }
}

const colourReadings = new ColourReadings();

/** How a shape is filled: its own colour, and the label colour that reads on it. */
export class ShapeFill {
  readonly #color: string | undefined;

  /** `color` is the shape's stored colour, if it has one. */
  constructor(color: string | undefined) {
    this.#color = color;
  }

  /**
   * How the shape is drawn (guide §10.6): any CSS colour fills it, with a black or white label,
   * whichever contrasts more; without one the plot and ink roles.
   */
  colors(): ShapeColors {
    const color = this.#color;
    const rgba = color === undefined ? undefined : ShapeFill.#readColor(color);
    if (!rgba) return { fill: COLORS.fill, label: COLORS.ink, halo: COLORS.fill };
    const shown = ShapeFill.#overPlot(rgba);
    return {
      fill: ShapeFill.#cssColor(rgba),
      label: ShapeFill.#labelColorOn(shown),
      halo: ShapeFill.#hexColor(shown),
    };
  }

  static #readColor(value: string): Rgba | undefined {
    return colourReadings.of(value);
  }

  static #cssColor([red, green, blue, alpha]: Rgba): string {
    if (alpha < 1) return `rgba(${red}, ${green}, ${blue}, ${Number(alpha.toFixed(3))})`;
    return ShapeFill.#hexColor([red, green, blue]);
  }

  static #hexColor(rgb: Rgb): string {
    const hex = (channel: number) => Math.round(channel).toString(16).padStart(2, "0");
    return `#${rgb.map(hex).join("")}`.toUpperCase();
  }

  static #labelColorOn(shown: Rgb): string {
    const dark = ShapeFill.#contrastRatio(shown, ShapeFill.#tokenRgb(LABEL_ON_FILL.dark));
    const light = ShapeFill.#contrastRatio(shown, ShapeFill.#tokenRgb(LABEL_ON_FILL.light));
    return light > dark ? LABEL_ON_FILL.light : LABEL_ON_FILL.dark;
  }

  static #tokenRgb(token: string): Rgb {
    const [red, green, blue] = ColourReadings.parseColor(token) ?? [0, 0, 0];
    return [red, green, blue];
  }

  static #overPlot([red, green, blue, alpha]: Rgba): Rgb {
    const plot = ShapeFill.#tokenRgb(COLORS.fill);
    const mix = (channel: number, under: number) => channel * alpha + under * (1 - alpha);
    return [mix(red, plot[0]), mix(green, plot[1]), mix(blue, plot[2])];
  }

  static #contrastRatio(first: Rgb, second: Rgb): number {
    return Colour.ofChannels(...first).contrastWith(Colour.ofChannels(...second));
  }
}

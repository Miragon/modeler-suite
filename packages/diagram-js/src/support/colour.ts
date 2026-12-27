import { LazyCanvasContext } from "./lazy-canvas-context.js";

const HEX_COLOUR = /^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const SERIALIZED_RGBA = /^rgba?\(\s*(\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\s*\)$/;
// Two start values that any colour differs from in one of them; not drawn.
const PROBE_DARK = "black";
const PROBE_LIGHT = "white";

const colourCanvas = new LazyCanvasContext({ willReadFrequently: true }, { width: 1, height: 1 });

/**
 * A colour in sRGB with its alpha, for the WCAG contrast of text on a fill (guide §10.6). Hex is
 * read here; any other CSS colour (a name, `rgb()`, `oklch()`) only in a browser, through a canvas.
 */
export class Colour {
  private constructor(
    readonly red: number,
    readonly green: number,
    readonly blue: number,
    readonly alpha: number,
  ) {}

  /**
   * A colour from its channels as a renderer computed them, 0 to 255 and unrounded, with `alpha`
   * 0 to 1 (opaque when left out).
   */
  static ofChannels(red: number, green: number, blue: number, alpha = 1): Colour {
    return new Colour(red, green, blue, alpha);
  }

  /** `#rgb`, `#rgba`, `#rrggbb` or `#rrggbbaa`; `undefined` for anything else. */
  static ofHex(text: string): Colour | undefined {
    if (!HEX_COLOUR.test(text)) return undefined;
    const short = text.length <= 5;
    const digits = short
      ? [...text.slice(1)].map((digit) => digit + digit).join("")
      : text.slice(1);
    const channel = (index: number) => parseInt(digits.slice(index * 2, index * 2 + 2), 16);
    return new Colour(
      channel(0),
      channel(1),
      channel(2),
      digits.length === 8 ? channel(3) / 255 : 1,
    );
  }

  /**
   * Any CSS colour: hex at once, the rest as the browser resolves it. Without a canvas (jsdom) or
   * for a value that is no colour, `undefined`.
   */
  static parse(text: string): Colour | undefined {
    const trimmed = text.trim();
    return Colour.ofHex(trimmed) ?? Colour.resolvedByCanvas(trimmed);
  }

  /** This colour as it shows over an opaque `ground`. */
  over(ground: Colour): Colour {
    const mix = (top: number, bottom: number) => top * this.alpha + bottom * (1 - this.alpha);
    return new Colour(
      mix(this.red, ground.red),
      mix(this.green, ground.green),
      mix(this.blue, ground.blue),
      1,
    );
  }

  /** WCAG 2 relative luminance, 0 for black to 1 for white. */
  luminance(): number {
    const linear = (channel: number) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(this.red) + 0.7152 * linear(this.green) + 0.0722 * linear(this.blue);
  }

  /** WCAG 2 contrast ratio, 1 to 21. */
  contrastWith(other: Colour): number {
    const [lighter, darker] = [this.luminance(), other.luminance()].sort((a, b) => b - a);
    return (lighter! + 0.05) / (darker! + 0.05);
  }

  private static resolvedByCanvas(text: string): Colour | undefined {
    const context = colourCanvas.get();
    if (!context) return undefined;
    // A value that is no colour leaves `fillStyle` as it was, so two start values tell it apart.
    context.fillStyle = PROBE_DARK;
    context.fillStyle = text;
    const fromDark = String(context.fillStyle);
    context.fillStyle = PROBE_LIGHT;
    context.fillStyle = text;
    if (String(context.fillStyle) !== fromDark) return undefined;
    // Names, rgb() and hsl() read back exactly as hex or rgba(), without the pixel readback that
    // privacy modes add noise to. Newer syntaxes (oklch(), lab(), color-mix()) read back in their
    // own form, so only those are painted.
    const serialized = SERIALIZED_RGBA.exec(fromDark);
    if (serialized) {
      const [, red, green, blue, alpha] = serialized;
      return new Colour(
        Number(red),
        Number(green),
        Number(blue),
        alpha === undefined ? 1 : Number(alpha),
      );
    }
    return Colour.ofHex(fromDark) ?? Colour.painted(context, text);
  }

  private static painted(context: CanvasRenderingContext2D, text: string): Colour {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = text;
    context.fillRect(0, 0, 1, 1);
    const { data } = context.getImageData(0, 0, 1, 1);
    return new Colour(data[0]!, data[1]!, data[2]!, data[3]! / 255);
  }
}

/** The ground a fill shows over and the two text colours to choose from, all in hex. */
export interface TextOnFillPalette<Dark extends string, Light extends string> {
  readonly ground: string;
  readonly dark: Dark;
  readonly light: Light;
}

/**
 * The text colour on a fill (guide §10.6): `dark` or `light`, whichever contrasts more with the
 * fill, so a fill the user picks keeps its text readable. A translucent fill counts as it shows
 * over the ground; a fill that cannot be read keeps `dark`.
 */
export function readableTextOn<Dark extends string, Light extends string>(
  fill: string,
  palette: TextOnFillPalette<Dark, Light>,
): Dark | Light {
  const parsed = Colour.parse(fill);
  const ground = Colour.ofHex(palette.ground);
  const dark = Colour.ofHex(palette.dark);
  const light = Colour.ofHex(palette.light);
  if (!parsed || !ground || !dark || !light) return palette.dark;
  const shown = parsed.over(ground);
  return shown.contrastWith(light) > shown.contrastWith(dark) ? palette.light : palette.dark;
}

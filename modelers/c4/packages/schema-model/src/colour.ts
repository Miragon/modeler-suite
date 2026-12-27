/*
 * WCAG 2.1 contrast and the mixes of SPEC 6.4 on `#rrggbb` colours. The light values of the
 * design system's roles the contrast rule measures against: the canvas ground
 * (`--cd-ui-grund`), the plot behind boxes and labels (`--cd-ui-plot`) and the ink (`--cd-ui-text`).
 */
// brand-lint-disable
export const CANVAS_GROUND = "#f9f7f7";
export const PLOT = "#ffffff";
const INK = "#1d1d1d";
const WHITE = "#ffffff";
// brand-lint-enable

const TEXT_CONTRAST = 4.5;
const LINE_CONTRAST = 3;

type Rgb = readonly [number, number, number];

const HEX = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i;

/** One `#rrggbb` colour; anything that is no hex colour reads as black, as before. */
export class Colour {
  readonly #channels: Rgb;

  constructor(hex: string) {
    this.#channels = Colour.#rgb(hex);
  }

  /** `#rrggbb` in lower case, or undefined for anything else. */
  static normalised(colour: string | undefined): string | undefined {
    if (colour === undefined) return undefined;
    const match = HEX.exec(colour.trim());
    if (!match?.[1]) return undefined;
    const digits =
      match[1].length === 3 ? [...match[1]].map((digit) => digit + digit).join("") : match[1];
    return `#${digits.toLowerCase()}`;
  }

  /** Structurizr's `shadeColor(colour, 100 - opacity)`: toward white, at most 90 %. */
  withOpacity(opacity: number | undefined): string {
    if (opacity === undefined || opacity >= 100) return this.hex();
    const share = Math.min(0.9, (100 - Math.max(0, opacity)) / 100);
    return this.#mixedToward(new Colour(WHITE), share);
  }

  /** `preferred` when it reaches 4.5:1 on this fill, else the ink or white (G §10.6). */
  textOn(preferred: string | undefined): string {
    if (preferred !== undefined && new Colour(preferred).#contrastWith(this) >= TEXT_CONTRAST)
      return preferred;
    return this.#readableText();
  }

  /**
   * The outline of this self-set fill without its own stroke: the fill mixed 20 % toward the ink,
   * then in 10 % steps until it reaches 3:1 on the canvas ground (SPEC 6.4).
   */
  derivedStroke(): string {
    const ink = new Colour(INK);
    const ground = new Colour(CANVAS_GROUND);
    let tenths = 2;
    let stroke = this.#mixedToward(ink, tenths / 10);
    while (new Colour(stroke).#contrastWith(ground) < LINE_CONTRAST && tenths < 10) {
      tenths += 1;
      stroke = this.#mixedToward(ink, tenths / 10);
    }
    return stroke;
  }

  hex(): string {
    return Colour.#hex(this.#channels);
  }

  /** The ink or white, whichever stands out more on this fill. */
  #readableText(): string {
    return new Colour(INK).#contrastWith(this) >= new Colour(WHITE).#contrastWith(this)
      ? INK
      : WHITE;
  }

  #contrastWith(other: Colour): number {
    const [lighter, darker] = [this.#luminance(), other.#luminance()].sort((a, b) => b - a);
    return ((lighter ?? 0) + 0.05) / ((darker ?? 0) + 0.05);
  }

  /** This colour moved `share` (0..1) of the way to `to`, each channel rounded. */
  #mixedToward(to: Colour, share: number): string {
    const start = this.#channels;
    const end = to.#channels;
    const channel = (index: 0 | 1 | 2) =>
      Math.round(start[index] + (end[index] - start[index]) * share);
    return Colour.#hex([channel(0), channel(1), channel(2)]);
  }

  #luminance(): number {
    const [red, green, blue] = this.#channels;
    const linear = (channel: number) => {
      const value = channel / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * linear(red) + 0.7152 * linear(green) + 0.0722 * linear(blue);
  }

  static #hex(channels: Rgb): string {
    return `#${channels.map((channel) => channel.toString(16).padStart(2, "0")).join("")}`;
  }

  static #rgb(colour: string): Rgb {
    const normalised = Colour.normalised(colour);
    if (normalised === undefined) return [0, 0, 0];
    const value = Number.parseInt(normalised.slice(1), 16);
    return [(value >> 16) & 0xff, (value >> 8) & 0xff, value & 0xff];
  }
}

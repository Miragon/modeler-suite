import { IconArtwork, type IconSanitizer } from "./IconArtwork.js";

/** What a story file bears many of: a drawing program's icon has a few kB. */
const MOST_BYTES = 100_000;

const KILOBYTE = 1000;

/** Why a file gives no icon, as a sentence for the user. */
export class IconFileRefusal extends Error {}

/** An SVG file the user brings as an icon, as egon-core stores it. */
export class OwnIconFile {
  constructor(
    private readonly file: File,
    private readonly sanitizer: IconSanitizer,
  ) {}

  /** The artwork, or an `IconFileRefusal`. */
  async artwork(): Promise<string> {
    const { name, size, type } = this.file;
    if (!/\.svg$/i.test(name) && type !== "image/svg+xml")
      throw new IconFileRefusal(`“${name}” is no SVG file. Choose a file that ends in .svg.`);
    if (size > MOST_BYTES)
      throw new IconFileRefusal(
        `“${name}” has ${Math.ceil(size / KILOBYTE)} kB. ` +
          `An icon may have ${MOST_BYTES / KILOBYTE} kB, as every story file carries it.`,
      );
    // egon-core's sanitizer alone reads the raw file: what is no SVG comes back empty, but for the
    // data URL of a picture, which it keeps.
    const artwork = this.sanitizer.sanitize(await this.#text());
    if (artwork.startsWith("data:") || new IconArtwork(artwork).isEmpty())
      throw new IconFileRefusal(
        `“${name}” gives no icon: it can't be read as SVG, or nothing in it can be drawn. ` +
          "Scripts, linked pictures and embedded pages are left out for safety. " +
          "Export it as plain SVG with shapes.",
      );
    return artwork;
  }

  async #text(): Promise<string> {
    try {
      return await this.file.text();
    } catch {
      throw new IconFileRefusal(`“${this.file.name}” can't be opened. Choose it again.`);
    }
  }
}

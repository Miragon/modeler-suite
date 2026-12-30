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
    const source = await this.#text();
    if (!OwnIconFile.#isSvg(source))
      throw new IconFileRefusal(`“${name}” can't be read as SVG. Export it again and retry.`);
    const artwork = this.sanitizer.sanitize(source);
    if (new IconArtwork(artwork).isEmpty())
      throw new IconFileRefusal(
        `Nothing in “${name}” can be drawn as an icon. ` +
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

  static #isSvg(source: string): boolean {
    const parsed = new DOMParser().parseFromString(source.trim(), "image/svg+xml");
    return (
      parsed.querySelector("parsererror") === null && parsed.documentElement.localName === "svg"
    );
  }
}

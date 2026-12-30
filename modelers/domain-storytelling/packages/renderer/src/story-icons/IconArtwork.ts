import { ChromeElement } from "@miragon/modeler-diagram-js";

/**
 * egon-core's service `domainStoryIconSanitizer`, which stores only safe artwork and paints it in
 * an element's colour. egon-core offers no API for either:
 * https://github.com/Miragon/egon-core/issues/514.
 */
export interface IconSanitizer {
  /** The artwork as a story stores it, an empty `<svg>` where nothing safe is left to draw. */
  sanitize(source: string): string;
  /** The artwork as the canvas draws it: every fill in one colour. */
  prepareForRendering(source: string, color: string): string;
}

/** The artwork of an icon in the dialog. */
export class IconArtwork {
  constructor(private readonly source: string) {}

  /** The icon in the text's colour, masked as in egon-core's palette. */
  glyph(): HTMLElement {
    const glyph = ChromeElement.of("span", "story-icon-glyph");
    glyph.setAttribute("aria-hidden", "true");
    glyph.style.setProperty("mask-image", `url("${this.#dataUrl()}")`);
    return glyph;
  }

  /** The icon as the canvas draws it. */
  picture(sanitizer: IconSanitizer, color: string): HTMLImageElement {
    const picture = ChromeElement.of("img", "story-icon-picture");
    const drawn = sanitizer.prepareForRendering(this.source, color);
    picture.src = new IconArtwork(drawn).#dataUrl();
    return picture;
  }

  isEmpty(): boolean {
    const parsed = new DOMParser().parseFromString(this.source, "image/svg+xml");
    return parsed.documentElement.childElementCount === 0;
  }

  /** egon-core stores a picture that is no SVG as a data URL. */
  #dataUrl(): string {
    if (this.source.startsWith("data:")) return this.source;
    const encodable = this.source.replace(/\p{Cs}/gu, "");
    return `data:image/svg+xml,${encodeURIComponent(encodable)}`;
  }
}

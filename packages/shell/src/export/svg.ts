const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export interface PixelSize {
  readonly width: number;
  readonly height: number;
}

/**
 * A parsed SVG: its size, its text and new elements in its namespace.
 */
export class SvgDocument {
  readonly #parsed: Document;

  /** Throws when the SVG does not parse or its root is no `<svg>`. */
  constructor(svg: string) {
    const parsed = new DOMParser().parseFromString(svg, "image/svg+xml");
    const root = parsed.documentElement;
    if (
      root.namespaceURI !== SVG_NAMESPACE ||
      root.localName !== "svg" ||
      parsed.getElementsByTagName("parsererror").length > 0
    ) {
      throw new Error("@miragon/modeler-shell: the SVG does not parse.");
    }
    this.#parsed = parsed;
  }

  /**
   * The SVG with every unpaired UTF-16 surrogate as U+FFFD. diagram-js leaves one where it breaks a
   * label inside an emoji, and since Chromium 159 the XML parser rejects the whole SVG for it.
   */
  static withoutLoneSurrogates(svg: string): string {
    return svg.replace(/\p{Surrogate}/gu, "\uFFFD");
  }

  get root(): Element {
    return this.#parsed.documentElement;
  }

  createElement(name: string): Element {
    return this.#parsed.createElementNS(SVG_NAMESPACE, name);
  }

  /** The characters the SVG draws as text, each once, in document order. */
  textCodePoints(): number[] {
    const text = Array.from(
      this.root.querySelectorAll("text, foreignObject"),
      (element) => element.textContent ?? "",
    ).join("");
    return [...new Set(Array.from(text, (character) => character.codePointAt(0) ?? 0))];
  }

  serialize(): string {
    return new XMLSerializer().serializeToString(this.#parsed);
  }

  /**
   * The root's own `width` and `height` in pixels, else its `viewBox`. Reads the root element only:
   * a pattern over the text would take the width of the first nested element when the root has a
   * relative size such as `100%`. With one side in pixels, the other follows the `viewBox`'s ratio,
   * as the browser sizes the image, so the drawing is not stretched.
   */
  size(): PixelSize {
    const width = SvgDocument.#absoluteLength(this.root.getAttribute("width"));
    const height = SvgDocument.#absoluteLength(this.root.getAttribute("height"));
    if (width !== undefined && height !== undefined) return { width, height };
    const viewBox = (this.root.getAttribute("viewBox") ?? "")
      .trim()
      .split(/[\s,]+/)
      .map(Number);
    const [, , viewBoxWidth = NaN, viewBoxHeight = NaN] = viewBox;
    if (viewBox.length === 4 && viewBoxWidth > 0 && viewBoxHeight > 0) {
      if (width !== undefined) return { width, height: (width * viewBoxHeight) / viewBoxWidth };
      if (height !== undefined) return { width: (height * viewBoxWidth) / viewBoxHeight, height };
      return { width: viewBoxWidth, height: viewBoxHeight };
    }
    return { width: width ?? FALLBACK_SIZE.width, height: height ?? FALLBACK_SIZE.height };
  }

  static #absoluteLength(value: string | null): number | undefined {
    const match = /^\s*(\d+(?:\.\d+)?)\s*(?:px)?\s*$/.exec(value ?? "");
    const length = match ? Number(match[1]) : NaN;
    return length > 0 ? length : undefined;
  }
}

/** What every modeler drew so far for an SVG without a usable size. */
const FALLBACK_SIZE: PixelSize = { width: 1000, height: 700 };

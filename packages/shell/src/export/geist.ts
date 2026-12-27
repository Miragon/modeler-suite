import { SvgDocument } from "./svg.js";

/** The family `@fontsource-variable/geist` registers, first in every renderer's text font-family. */
const GEIST_FAMILY = "Geist Variable";

/** One subset of Geist: its file and the characters it draws. */
export interface GeistFace {
  /** The font file: a `data:` URL, or a URL the page may fetch. It goes into the SVG inline. */
  readonly src: string;
  /** The subset's CSS `unicode-range`; a face without one draws every character. */
  readonly unicodeRange?: string | undefined;
  /** The CSS `font-weight`; the whole variable axis, `100 900`, when left out. */
  readonly weight?: string | undefined;
  /** The CSS `font-style`; `normal` when left out. */
  readonly style?: string | undefined;
}

/**
 * The `unicode-range` of each subset of `@fontsource-variable/geist` 5.3.0, in the order its CSS
 * declares them, for faces given by hand.
 */
export const GEIST_UNICODE_RANGES = {
  cyrillicExt: "U+0460-052F,U+1C80-1C8A,U+20B4,U+2DE0-2DFF,U+A640-A69F,U+FE2E-FE2F",
  cyrillic: "U+0301,U+0400-045F,U+0490-0491,U+04B0-04B1,U+2116",
  vietnamese:
    "U+0102-0103,U+0110-0111,U+0128-0129,U+0168-0169,U+01A0-01A1,U+01AF-01B0,U+0300-0301,U+0303-0304,U+0308-0309,U+0323,U+0329,U+1EA0-1EF9,U+20AB",
  latinExt:
    "U+0100-02BA,U+02BD-02C5,U+02C7-02CC,U+02CE-02D7,U+02DD-02FF,U+0304,U+0308,U+0329,U+1D00-1DBF,U+1E00-1E9F,U+1EF2-1EFF,U+2020,U+20A0-20AB,U+20AD-20C0,U+2113,U+2C60-2C7F,U+A720-A7FF",
  latin:
    "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD",
} as const;

/**
 * The page's own Geist: every `@font-face` of 'Geist Variable' in its stylesheets, also inside
 * `@media`, `@supports`, `@layer` and `@import`, in their order, each `src` resolved against its
 * stylesheet. A cross-origin stylesheet hides its rules and is skipped.
 */
export function pageGeistFaces(): GeistFace[] {
  const faces: GeistFace[] = [];
  const seen = new Set<string>();
  for (const rule of new StylesheetFontFaces(Array.from(document.styleSheets)).rules()) {
    const face = new PageFontFace(rule).geistFace();
    if (face === undefined) continue;
    const key = `${face.src} ${face.unicodeRange ?? ""}`;
    if (seen.has(key)) continue;
    seen.add(key);
    faces.push(face);
  }
  return faces;
}

/**
 * The SVG with the Geist faces its text uses in a `<style>` up front, each file inline as a
 * `data:` URL, and a hidden text per face in that face's style and weight. Returns the SVG
 * unchanged when no face draws a character of its text. Throws when the SVG does not parse or a
 * font file cannot be read.
 */
export async function embedGeist(
  svg: string,
  faces: readonly GeistFace[] = pageGeistFaces(),
): Promise<string> {
  const parsed = new SvgDocument(svg);
  const root = parsed.root;
  const codePoints = parsed.textCodePoints();
  const used = faces
    .map((face) => new EmbeddableFace(face))
    .filter((face) => codePoints.some((codePoint) => face.ranges.includes(codePoint)));
  if (used.length === 0) return svg;

  const rules = await Promise.all(
    used.map(async (face) => face.fontFaceRule(await face.inlinedFontFile())),
  );
  const defs = parsed.createElement("defs");
  const style = parsed.createElement("style");
  style.textContent = rules.join("");
  defs.append(style);

  // An SVG image counts as loaded before a subset that only a later character of a label needs
  // has loaded (designIQ, headless Chromium: the Ł in "Kettle from Łódź" after latin), and that
  // text comes out in the system sans. A hidden text up front, one per face in that face's style
  // and weight and in a character only that face draws, makes every subset load first. Its font
  // goes in as a style, which a rule of the SVG's own stylesheet cannot override.
  const preload = parsed.createElement("g");
  preload.setAttribute("visibility", "hidden");
  used.forEach((face, index) => {
    const laterFaces = used.slice(index + 1).filter((later) => later.sameStyleAndWeight(face));
    const sample = face.sampleCharacter(laterFaces, codePoints);
    if (sample === undefined) return;
    const text = parsed.createElement("text");
    text.setAttribute("style", face.preloadTextStyle());
    text.textContent = sample;
    preload.append(text);
  });
  root.insertBefore(preload, root.firstChild);
  root.insertBefore(defs, preload);
  return parsed.serialize();
}

type CodePointRange = readonly [low: number, high: number];

const EVERY_CODE_POINT: readonly CodePointRange[] = [[0, 0x10ffff]];

/**
 * The code points of a CSS `unicode-range`.
 */
class UnicodeRanges {
  readonly #ranges: readonly CodePointRange[];

  /** `U+0-FF, U+131, U+4??` as the CSSOM or fontsource writes it; none is every code point. */
  constructor(unicodeRange: string | undefined) {
    this.#ranges = unicodeRange?.trim()
      ? unicodeRange.split(",").flatMap(UnicodeRanges.#parsePart)
      : EVERY_CODE_POINT;
  }

  static #parsePart(this: void, part: string): CodePointRange[] {
    const match = /^\s*u\+([0-9a-f?]{1,6})(?:-([0-9a-f]{1,6}))?\s*$/i.exec(part);
    if (!match) return [];
    const [, start = "", end] = match;
    if (start.includes("?")) {
      return [
        [
          Number.parseInt(start.replaceAll("?", "0"), 16),
          Number.parseInt(start.replaceAll("?", "f"), 16),
        ],
      ];
    }
    return [[Number.parseInt(start, 16), Number.parseInt(end ?? start, 16)]];
  }

  includes(codePoint: number): boolean {
    return this.#ranges.some(([low, high]) => codePoint >= low && codePoint <= high);
  }

  /** The code points of each range in order, at most `limit` + 1 of each. */
  *leadingCodePoints(limit: number): Generator<number> {
    for (const [low, high] of this.#ranges) {
      const last = Math.min(high, low + limit);
      for (let codePoint = low; codePoint <= last; codePoint++) yield codePoint;
    }
  }
}

/**
 * A Geist face to embed in an SVG: the characters it draws and its inline `@font-face` rule.
 */
class EmbeddableFace {
  readonly ranges: UnicodeRanges;

  constructor(private readonly face: GeistFace) {
    this.ranges = new UnicodeRanges(face.unicodeRange);
  }

  /**
   * A visible character that this face draws and no later face of its style and weight does: of
   * faces with the same style and weight whose ranges overlap, the last one declared draws the
   * character (CSS Fonts 4, `unicode-range`); a face of another style or weight never takes it. One
   * of the text first; for a face the text uses only for white space, one of its own ranges.
   */
  sampleCharacter(
    laterFaces: readonly EmbeddableFace[],
    textCodePoints: readonly number[],
  ): string | undefined {
    const drawsAlone = (codePoint: number): boolean =>
      VISIBLE.test(String.fromCodePoint(codePoint)) &&
      this.ranges.includes(codePoint) &&
      !laterFaces.some((later) => later.ranges.includes(codePoint));
    const fromText = textCodePoints.find(drawsAlone);
    if (fromText !== undefined) return String.fromCodePoint(fromText);
    for (const codePoint of this.ranges.leadingCodePoints(SAMPLE_SEARCH_LIMIT)) {
      if (drawsAlone(codePoint)) return String.fromCodePoint(codePoint);
    }
    return undefined;
  }

  get #style(): string {
    return EmbeddableFace.#normalizedDescriptor(this.face.style) || "normal";
  }

  get #weight(): string {
    return EmbeddableFace.#normalizedDescriptor(this.face.weight) || "100 900";
  }

  static #normalizedDescriptor(value: string | undefined): string {
    return value?.trim().replace(/\s+/g, " ").toLowerCase() ?? "";
  }

  sameStyleAndWeight(other: EmbeddableFace): boolean {
    return this.#style === other.#style && this.#weight === other.#weight;
  }

  /**
   * Font properties that pick this face: its style and weight, where a descriptor's range
   * (`100 900`, `oblique 0deg 10deg`), which no property takes, gives its first value.
   */
  preloadTextStyle(): string {
    const style = EmbeddableFace.#leadingWords(this.#style, 2);
    const weight = EmbeddableFace.#leadingWords(this.#weight, 1);
    return `font-family:'${GEIST_FAMILY}';font-style:${style};font-weight:${weight}`;
  }

  static #leadingWords(descriptor: string, count: number): string {
    return descriptor.split(" ").slice(0, count).join(" ");
  }

  fontFaceRule(dataUrl: string): string {
    const descriptors = [
      `font-family:'${GEIST_FAMILY}'`,
      `font-style:${this.#style}`,
      `font-weight:${this.#weight}`,
      // swap: a face still loading when the image is drawn shows its text in the system sans,
      // where block would leave the text out of the PNG.
      "font-display:swap",
      `src:url("${dataUrl.replace(/["\\\n]/g, encodeURIComponent)}")`,
    ];
    if (this.face.unicodeRange?.trim()) descriptors.push(`unicode-range:${this.face.unicodeRange}`);
    return `@font-face{${descriptors.join(";")}}`;
  }

  inlinedFontFile(): Promise<string> {
    const src = this.face.src;
    if (src.startsWith("data:")) return Promise.resolve(EmbeddableFace.#asFontDataUrl(src));
    return inlinedFontFiles.read(new URL(src, document.baseURI).href);
  }

  static #asFontDataUrl(dataUrl: string): string {
    return /^data:font\//i.test(dataUrl)
      ? dataUrl
      : dataUrl.replace(/^data:[^;,]*/, "data:font/woff2");
  }
}

/**
 * The `@font-face` rules of stylesheets, also inside `@media`, `@supports`, `@layer` and `@import`.
 */
class StylesheetFontFaces {
  constructor(private readonly sheets: readonly CSSStyleSheet[]) {}

  *rules(): Generator<CSSFontFaceRule> {
    for (const sheet of this.sheets) {
      let rules: CSSRuleList;
      try {
        rules = sheet.cssRules;
      } catch {
        continue;
      }
      yield* StylesheetFontFaces.#fontFaceRulesIn(rules);
    }
  }

  static *#fontFaceRulesIn(rules: CSSRuleList): Generator<CSSFontFaceRule> {
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSFontFaceRule) yield rule;
      else if (rule instanceof CSSImportRule)
        yield* new StylesheetFontFaces(rule.styleSheet ? [rule.styleSheet] : []).rules();
      else if (rule instanceof CSSGroupingRule)
        yield* StylesheetFontFaces.#fontFaceRulesIn(rule.cssRules);
    }
  }
}

/**
 * One `@font-face` rule of the page, read as a Geist face.
 */
class PageFontFace {
  constructor(private readonly rule: CSSFontFaceRule) {}

  /** The face, if the rule declares Geist with a `url()` source. */
  geistFace(): GeistFace | undefined {
    const family = this.rule.style.getPropertyValue("font-family").trim();
    if (family.replace(/^(["'])(.*)\1$/, "$2") !== GEIST_FAMILY) return undefined;
    const src = /url\(\s*(["']?)(.*?)\1\s*\)/.exec(this.rule.style.getPropertyValue("src"))?.[2];
    if (!src) return undefined;
    return {
      src: new URL(src, this.rule.parentStyleSheet?.href ?? document.baseURI).href,
      unicodeRange: this.#descriptor("unicode-range"),
      weight: this.#descriptor("font-weight"),
      style: this.#descriptor("font-style"),
    };
  }

  #descriptor(name: string): string | undefined {
    return this.rule.style.getPropertyValue(name).trim() || undefined;
  }
}

const VISIBLE = /[\p{L}\p{M}\p{N}\p{P}\p{S}]/u;

/** How far a face's own ranges are searched for a character when the text has none of its own. */
const SAMPLE_SEARCH_LIMIT = 256;

/** Each fetched font file as a `data:` URL, once per page; a failed read is tried again next time. */
class InlinedFontFiles {
  readonly #reads = new Map<string, Promise<string>>();

  read(href: string): Promise<string> {
    const known = this.#reads.get(href);
    if (known) return known;
    const reading = InlinedFontFiles.#readAsDataUrl(href);
    this.#reads.set(href, reading);
    reading.catch(() => this.#reads.delete(href));
    return reading;
  }

  static async #readAsDataUrl(href: string): Promise<string> {
    const response = await fetch(href);
    if (!response.ok)
      throw new Error(`@miragon/modeler-shell: ${href} answered ${response.status}.`);
    const file = await response.blob();
    const type = file.type.startsWith("font/") ? file.type : "font/woff2";
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () =>
        reject(reader.error ?? new Error(`@miragon/modeler-shell: could not read ${href}.`));
      reader.readAsDataURL(new Blob([file], { type }));
    });
  }
}

const inlinedFontFiles = new InlinedFontFiles();

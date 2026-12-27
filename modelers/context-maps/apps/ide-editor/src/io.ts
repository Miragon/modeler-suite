import { MIRAGON } from "@miragon/context-maps-renderer";
import { GEIST_UNICODE_RANGES, svgToPng, type GeistFace } from "@miragon/modeler-shell/export";
import cyrillicExt from "@fontsource-variable/geist/files/geist-cyrillic-ext-wght-normal.woff2?dataurl";
import cyrillic from "@fontsource-variable/geist/files/geist-cyrillic-wght-normal.woff2?dataurl";
import vietnamese from "@fontsource-variable/geist/files/geist-vietnamese-wght-normal.woff2?dataurl";
import latinExt from "@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2?dataurl";
import latin from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?dataurl";
import { EMBED_KEYWORD, encodeDoc, pngInsertText } from "@miragon/context-maps-schema-model";

const SVG_ATTR = "data-tt-document";

/** `hell['--cd-ui-grund']`: a picture is light in every mode (guide §10.7); `theme.sync` pins it. */
const PNG_BACKGROUND = MIRAGON.grau;

/** The CSP has no connect-src, so data: URLs; latin last, as of overlapping ranges the last draws. */
const GEIST_FACES: readonly GeistFace[] = [
  { src: cyrillicExt, unicodeRange: GEIST_UNICODE_RANGES.cyrillicExt },
  { src: cyrillic, unicodeRange: GEIST_UNICODE_RANGES.cyrillic },
  { src: vietnamese, unicodeRange: GEIST_UNICODE_RANGES.vietnamese },
  { src: latinExt, unicodeRange: GEIST_UNICODE_RANGES.latinExt },
  { src: latin, unicodeRange: GEIST_UNICODE_RANGES.latin },
];

export interface EmbeddedPng {
  readonly blob: Blob;
  readonly fontFallback: boolean;
}

/**
 * The map's pictures with the document inside, so a picture opens again as the map.
 */
export class EmbeddedMap {
  constructor(
    private readonly svg: string,
    private readonly documentText: string,
  ) {}

  toSvg(): string {
    return this.svg.replace(/<svg\b/, `<svg ${SVG_ATTR}="${encodeDoc(this.documentText)}"`);
  }

  async toPng(): Promise<EmbeddedPng> {
    let fontFallback = false;
    const png = await svgToPng(this.svg, {
      background: PNG_BACKGROUND,
      fonts: GEIST_FACES,
      onFontFallback: () => {
        fontFallback = true;
      },
    });
    const withScene = pngInsertText(
      new Uint8Array(await png.arrayBuffer()),
      EMBED_KEYWORD,
      encodeDoc(this.documentText),
    );
    return { blob: new Blob([withScene as BlobPart], { type: "image/png" }), fontFallback };
  }
}

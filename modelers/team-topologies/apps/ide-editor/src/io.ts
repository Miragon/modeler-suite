import { GEIST_UNICODE_RANGES, svgToPng, type GeistFace } from "@miragon/modeler-shell/export";
import cyrillicExt from "@fontsource-variable/geist/files/geist-cyrillic-ext-wght-normal.woff2?dataurl";
import cyrillic from "@fontsource-variable/geist/files/geist-cyrillic-wght-normal.woff2?dataurl";
import vietnamese from "@fontsource-variable/geist/files/geist-vietnamese-wght-normal.woff2?dataurl";
import latinExt from "@fontsource-variable/geist/files/geist-latin-ext-wght-normal.woff2?dataurl";
import latin from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?dataurl";
import tokens from "@miragon/team-topologies-renderer/theme/cd-tokens.generated.json";
import { EMBED_KEYWORD, encodeDoc, pngInsertText } from "@miragon/team-topologies-schema-model";

/** The webview's CSP has no `connect-src`, so the faces travel inline instead of being fetched. */
const GEIST_FACES: readonly GeistFace[] = [
  { src: cyrillicExt, unicodeRange: GEIST_UNICODE_RANGES.cyrillicExt },
  { src: cyrillic, unicodeRange: GEIST_UNICODE_RANGES.cyrillic },
  { src: vietnamese, unicodeRange: GEIST_UNICODE_RANGES.vietnamese },
  { src: latinExt, unicodeRange: GEIST_UNICODE_RANGES.latinExt },
  { src: latin, unicodeRange: GEIST_UNICODE_RANGES.latin },
];

const PNG_BACKGROUND = tokens.hell["--cd-ui-grund"];

const SVG_ATTR = "data-tt-document";

/** A picture of the diagram that carries the document, so it opens again as the diagram. */
export class EmbeddedDocument {
  constructor(
    private readonly svg: string,
    private readonly documentText: string,
  ) {}

  inSvg(): string {
    return this.svg.replace(/<svg\b/, `<svg ${SVG_ATTR}="${encodeDoc(this.documentText)}"`);
  }

  async inPng(options: EmbeddedPngOptions): Promise<Blob> {
    const png = await svgToPng(this.svg, {
      background: PNG_BACKGROUND,
      fonts: GEIST_FACES,
      onFontFallback: options.onFontFallback,
    });
    const withScene = pngInsertText(
      new Uint8Array(await png.arrayBuffer()),
      EMBED_KEYWORD,
      encodeDoc(this.documentText),
    );
    return new Blob([withScene as BlobPart], { type: "image/png" });
  }
}

export interface EmbeddedPngOptions {
  /** Called when Geist could not be embedded and the labels came out in the system sans. */
  onFontFallback(reason: unknown): void;
}

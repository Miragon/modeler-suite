import { ContentType } from "../core/content-type.js";
import { ModelId } from "../core/model-id.js";
import type { ConfluenceNotation } from "../core/notation.js";
import type { ConfluenceClient } from "../confluence/confluence-client.js";
import { CustomContentModel } from "../confluence/custom-content-models.js";
import { PictureAttachment } from "../confluence/picture-attachment.js";

type AdfNode = Readonly<Record<string, unknown>>;

const text = (value: string, href?: string): AdfNode =>
  href
    ? { type: "text", text: value, marks: [{ type: "link", attrs: { href } }] }
    : { type: "text", text: value };
const paragraph = (...content: AdfNode[]): AdfNode => ({ type: "paragraph", content });
const heading = (level: number, value: string, href?: string): AdfNode => ({
  type: "heading",
  attrs: { level },
  content: [text(value, href)],
});
const bulletList = (items: readonly string[]): AdfNode => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: [paragraph(text(item))] })),
});
const doc = (...content: AdfNode[]): AdfNode => ({ type: "doc", version: 1, content });

/** A PNG's size from its IHDR chunk, which always follows the 8-byte signature. */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
}

/**
 * Confluence's exports take a picture as a `data:` URL in an external media node. The editor
 * renders its PNG at twice its size, so it shows at half its pixels.
 */
function picture(png: Uint8Array): AdfNode {
  const { width, height } = pngSize(png);
  return {
    type: "mediaSingle",
    attrs: { layout: "center" },
    content: [
      {
        type: "media",
        attrs: {
          type: "external",
          url: `data:image/png;base64,${base64(png)}`,
          width: Math.round(width / 2),
          height: Math.round(height / 2),
        },
      },
    ],
  };
}

/** The most lines a section writes, so a large model keeps an export small. */
const MAX_LINES = 200;

/**
 * An embedded model in a page's PDF and Word export and in the page history. The export cannot
 * run the canvas: it shows the picture the model keeps of itself, then the notation's outline. It
 * reads as the app, since an export may run without a user.
 */
export class PageExport {
  readonly #client: ConfluenceClient;
  readonly #notations: readonly ConfluenceNotation[];

  constructor(client: ConfluenceClient, notations: readonly ConfluenceNotation[]) {
    this.#client = client;
    this.#notations = notations;
  }

  async adf(modelId: string | undefined): Promise<AdfNode> {
    if (!modelId) return doc(paragraph(text("No model chosen yet.")));
    const id = ModelId.of(modelId);
    try {
      const [details, png] = await Promise.all([
        new CustomContentModel(this.#client, id).details(),
        new PictureAttachment(this.#client, id).download().catch((error: unknown) => {
          console.warn("modeler-confluence: no picture for the export", error);
          return undefined;
        }),
      ]);
      const moduleKey = ContentType.moduleKeyOf(details.type);
      const notation = this.#notations.find((each) => each.moduleKey === moduleKey);
      const sections = notation?.outline(details.stored.text).sections ?? [];
      return doc(
        heading(3, `${notation?.name ?? "Model"}: ${details.title}`, details.url),
        ...(png ? [picture(png)] : []),
        ...sections.flatMap((section) => [
          heading(4, section.title),
          bulletList(section.lines.slice(0, MAX_LINES)),
          ...(section.lines.length > MAX_LINES
            ? [paragraph(text(`… and ${section.lines.length - MAX_LINES} more.`))]
            : []),
        ]),
      );
    } catch (error) {
      console.error("modeler-confluence: export failed", error);
      return doc(paragraph(text("The model could not be read for the export.")));
    }
  }
}

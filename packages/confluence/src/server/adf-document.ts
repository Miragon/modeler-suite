import type { ModelPicture } from "../core/model-picture.js";
import type { OutlineSection } from "../core/model-outline.js";

type AdfNode = Readonly<Record<string, unknown>>;

/** The most lines a section writes, so a large model keeps an export small. */
const MAX_SECTION_LINES = 200;

/**
 * An Atlassian document (ADF), built block by block: what a macro's `adfExport` returns for a
 * page's PDF and Word export and its history.
 */
export class AdfDocument {
  readonly #content: AdfNode[] = [];

  heading(level: number, value: string, href?: string): this {
    this.#content.push({
      type: "heading",
      attrs: { level },
      content: [AdfDocument.#text(value, href)],
    });
    return this;
  }

  paragraph(value: string): this {
    this.#content.push(AdfDocument.#paragraph(value));
    return this;
  }

  /** The picture centred, as Confluence's exports take it: a `data:` URL in an external media node. */
  picture(picture: ModelPicture): this {
    const { width, height } = picture;
    this.#content.push({
      type: "mediaSingle",
      attrs: { layout: "center" },
      content: [
        { type: "media", attrs: { type: "external", url: picture.dataUrl(), width, height } },
      ],
    });
    return this;
  }

  /** A heading and a bullet list, cut at `MAX_SECTION_LINES` with a line that says how many more. */
  section(section: OutlineSection): this {
    this.heading(4, section.title);
    this.#content.push({
      type: "bulletList",
      content: section.lines.slice(0, MAX_SECTION_LINES).map((line) => ({
        type: "listItem",
        content: [AdfDocument.#paragraph(line)],
      })),
    });
    const more = section.lines.length - MAX_SECTION_LINES;
    return more > 0 ? this.paragraph(`… and ${more} more.`) : this;
  }

  toJSON(): AdfNode {
    return { type: "doc", version: 1, content: [...this.#content] };
  }

  static #text(value: string, href?: string): AdfNode {
    return href
      ? { type: "text", text: value, marks: [{ type: "link", attrs: { href } }] }
      : { type: "text", text: value };
  }

  static #paragraph(value: string): AdfNode {
    return { type: "paragraph", content: [AdfDocument.#text(value)] };
  }
}

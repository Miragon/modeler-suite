import type { Box, FieldName, Point, ResolvedElementStyle } from "@miragon/c4-schema-model";
import { Colour } from "./colour.js";
import { DrillBadgeLayout } from "./drillBadge.js";
import { ShapeGeometry } from "./shapes.js";
import type {
  Scene,
  SceneBoundary,
  SceneElement,
  SceneGroup,
  SceneRelationship,
} from "../model/index.js";
import { TextMetrics, type TextFont } from "./textMetrics.js";
import type { TextBand, TextBandName, TextBands, TextRole } from "./textTypes.js";
import {
  BOUNDARY_CAPTION,
  BOUNDARY_FONTS,
  ELEMENT_FONTS,
  ELEMENT_GAPS,
  GROUP_CAPTION,
  GROUP_FONT,
  NAME_MAX_LINES,
  LABEL_REACH,
  RELATIONSHIP_FONTS,
  RELATIONSHIP_LABEL,
  TITLE_BLOCK,
  TITLE_FONTS,
  TYPE_LINE_MAX_LINES,
} from "./typography.js";
import { TextWrap, type FittedLines } from "./wrap.js";

/**
 * The text of one drawn item laid out in bands: an element's stack, a relationship's label, a
 * boundary's or group's caption, the title block.
 */
export class TextLayout implements TextBands {
  readonly area: Box;
  readonly bands: readonly TextBand[];
  readonly backing: Box | undefined;

  private constructor({ area, bands, backing }: TextBands) {
    this.area = area;
    this.bands = bands;
    this.backing = backing;
  }

  /** The text colour on a fill the author set, else undefined: the roles draw it (SPEC 6.4). */
  static selfSetTextColour(style: {
    readonly fill: string | undefined;
    readonly text: string | undefined;
  }): string | undefined {
    if (style.text !== undefined) return style.text;
    return style.fill === undefined ? undefined : new Colour(style.fill).readableText();
  }

  static #heightOf(band: PendingBand): number {
    return (
      Math.max(band.fitted.lines.length, band.minimumLines) *
      new TextMetrics(band.font).lineHeight()
    );
  }

  static #stackHeight(bands: readonly PendingBand[]): number {
    return bands.reduce(
      (sum, band, index) => sum + TextLayout.#heightOf(band) + (index === 0 ? 0 : band.gapBefore),
      0,
    );
  }

  /** Places the bands one below the other from `top`, each the full `width` wide. */
  static #placeBands(
    bands: readonly PendingBand[],
    { x, top, width }: { readonly x: number; readonly top: number; readonly width: number },
    align: TextBand["align"],
    colour: string | undefined,
  ): TextBand[] {
    let y = top;
    return bands.map((band, index) => {
      if (index > 0) y += band.gapBefore;
      const height = TextLayout.#heightOf(band);
      const placed: TextBand = {
        band: band.band,
        field: band.field,
        box: { x, y, width, height },
        font: band.font,
        lines: band.fitted.lines,
        truncated: band.fitted.truncated,
        fullText: band.fitted.truncated ? TextLayout.#tooltipText(band.text) : undefined,
        align,
        role: band.role,
        colour,
      };
      y += height;
      return placed;
    });
  }

  static #typeField(element: SceneElement): FieldName | undefined {
    if (element.kind === "container" || element.kind === "component") return "technology";
    return element.kind === "custom" ? "metadata" : undefined;
  }

  /** The area above the drill badge, unless the shape is too small to give anything up. */
  static #aboveBadge(area: Box, badgeTop: number, minimum: number): Box {
    const limit = badgeTop - 4;
    if (area.y + area.height <= limit) return area;
    const height = limit - area.y;
    return height >= minimum ? { ...area, height } : area;
  }

  /**
   * The text stack of an element (SPEC 6.3): name, type line and description, centred in the shape's
   * text area, in diagram coordinates. The drawing, the label editor and its hit test read this one
   * layout, so the editor lies exactly over the band it edits.
   */
  static ofElement(element: SceneElement): TextLayout {
    const generation = TextMetrics.measurementGeneration();
    const cached = elementLayouts.get(element);
    if (cached?.generation === generation) return cached.layout;
    const layout = new TextLayout(TextLayout.#layoutElement(element));
    elementLayouts.set(element, { generation, layout });
    return layout;
  }

  static #layoutElement(element: SceneElement): TextBands {
    const shape = ShapeGeometry.drawnShape(element.shape);
    const { x, y, width, height } = element.box;
    const nameLine = new TextMetrics(ELEMENT_FONTS.name).lineHeight();
    let area = new ShapeGeometry(shape).textAreaOf(width, height);
    const badge = DrillBadgeLayout.of(element);
    if (badge) area = TextLayout.#aboveBadge(area, badge.box.y - y, nameLine);
    const style: ResolvedElementStyle = element.style;

    const nameLines = Math.max(1, Math.min(NAME_MAX_LINES, Math.floor(area.height / nameLine)));
    const pending: PendingBand[] = [
      {
        band: "name",
        field: "name",
        font: ELEMENT_FONTS.name,
        fitted: new TextWrap(ELEMENT_FONTS.name).fitLines(
          TextWrap.withoutLineBreaks(element.name),
          area.width,
          nameLines,
        ),
        text: element.name,
        role: "cd-c-fill-text",
        minimumLines: 1,
        gapBefore: 0,
      },
    ];

    const typeLine = new TextMetrics(ELEMENT_FONTS.type).lineHeight();
    const typeRoom = area.height - TextLayout.#stackHeight(pending) - ELEMENT_GAPS.beforeType;
    if (style.metadata && element.typeLine.trim() !== "" && typeLine <= typeRoom) {
      const flat = TextWrap.withoutLineBreaks(element.typeLine);
      const lines = Math.min(TYPE_LINE_MAX_LINES, Math.floor(typeRoom / typeLine));
      pending.push({
        band: "type",
        field: TextLayout.#typeField(element),
        font: ELEMENT_FONTS.type,
        fitted: new TextWrap(ELEMENT_FONTS.type).balanced(
          new TextWrap(ELEMENT_FONTS.type).fitLines(flat, area.width, lines),
          flat,
          area.width,
        ),
        text: element.typeLine,
        role: "cd-c-fill-text-leise",
        minimumLines: 1,
        gapBefore: ELEMENT_GAPS.beforeType,
      });
    }

    if (style.description && element.description.trim() !== "") {
      const room = area.height - TextLayout.#stackHeight(pending) - ELEMENT_GAPS.beforeDescription;
      const lines = Math.floor(room / new TextMetrics(ELEMENT_FONTS.description).lineHeight());
      if (lines >= 1) {
        pending.push({
          band: "description",
          field: "description",
          font: ELEMENT_FONTS.description,
          fitted: new TextWrap(ELEMENT_FONTS.description).fitLines(
            element.description,
            area.width,
            lines,
          ),
          text: element.description,
          role: "cd-c-fill-text",
          minimumLines: 0,
          gapBefore: ELEMENT_GAPS.beforeDescription,
        });
      }
    }

    const top = y + area.y + (area.height - TextLayout.#stackHeight(pending)) / 2;
    const absoluteArea = { x: x + area.x, y: y + area.y, width: area.width, height: area.height };
    return {
      area: absoluteArea,
      bands: TextLayout.#placeBands(
        pending,
        { x: absoluteArea.x, top, width: area.width },
        "centre",
        TextLayout.selfSetTextColour(style),
      ),
      backing: undefined,
    };
  }

  /**
   * A relationship's label (SPEC 6.3), centred on its label box: up to three description lines and
   * two of the `[technology]`, each band's lines balanced, on a ground just large enough for the text.
   * The ground keeps to the 160 wide slot while the text fits it in up to 72 high, and widens up to
   * 240 for the rest; only text that does not fit 240 × 72 is cut short.
   */
  static ofRelationshipLabel(relationship: SceneRelationship): TextLayout {
    const generation = TextMetrics.measurementGeneration();
    const cached = labelLayouts.get(relationship);
    if (cached?.generation === generation) return cached.layout;
    const layout = new TextLayout(TextLayout.#layoutLabel(relationship));
    labelLayouts.set(relationship, { generation, layout });
    return layout;
  }

  static #layoutLabel(relationship: SceneRelationship): TextBands {
    const slot = relationship.labelBox;
    const { style } = relationship;
    const { padding, groundPadding } = RELATIONSHIP_LABEL;
    const description =
      style.description && relationship.description.trim() !== ""
        ? relationship.description
        : undefined;
    const technology =
      style.metadata && relationship.technology.trim() !== ""
        ? `[${relationship.technology}]`
        : undefined;
    if (description === undefined && technology === undefined) {
      return { area: slot, bands: [], backing: undefined };
    }
    const { width, pending } = TextLayout.#fittedLabel(
      description,
      technology,
      slot.width - 2 * padding,
    );
    const height = TextLayout.#stackHeight(pending);
    const centre = { x: slot.x + slot.width / 2, y: slot.y + slot.height / 2 };
    const bands = TextLayout.#placeBands(
      pending,
      { x: centre.x - width / 2, top: centre.y - height / 2, width },
      "centre",
      style.text,
    );
    const widest = Math.max(
      0,
      ...bands.flatMap((band) =>
        band.lines.map((line) => new TextMetrics(band.font).textWidth(line)),
      ),
    );
    const area = TextLayout.#centredIn(
      slot,
      Math.max(slot.width, width + 2 * padding),
      Math.max(slot.height, height + 2 * groundPadding),
    );
    const backing =
      widest > 0
        ? TextLayout.#centredIn(slot, widest + 2 * padding, height + 2 * groundPadding)
        : undefined;
    return { area, bands, backing };
  }

  /**
   * The narrowest text width, from the slot's up to the reach's in steps of 8, at which every line
   * fits without a cut and the stack fits the reach's height; else the reach's width, with the
   * technology and then the description giving up lines until the stack fits.
   */
  static #fittedLabel(
    description: string | undefined,
    technology: string | undefined,
    slotWidth: number,
  ): { width: number; pending: PendingBand[] } {
    const { padding, groundPadding, descriptionLines, technologyLines } = RELATIONSHIP_LABEL;
    const widest = Math.max(slotWidth, LABEL_REACH.width - 2 * padding);
    const tallest = LABEL_REACH.height - 2 * groundPadding;
    const counts = (width: number) => ({
      description:
        description === undefined
          ? 0
          : new TextWrap(RELATIONSHIP_FONTS.description).wrapText(description, width).length,
      technology:
        technology === undefined
          ? 0
          : new TextWrap(RELATIONSHIP_FONTS.technology).wrapText(technology, width).length,
    });
    for (let width = slotWidth; width <= widest; width += LABEL_WIDTH_STEP) {
      const lines = counts(width);
      if (lines.description > descriptionLines || lines.technology > technologyLines) continue;
      const pending = TextLayout.#labelBands(description, technology, width, lines);
      if (TextLayout.#stackHeight(pending) <= tallest) return { width, pending };
    }
    const wanted = counts(widest);
    const lines = {
      description: Math.min(wanted.description, descriptionLines),
      technology: Math.min(wanted.technology, technologyLines),
    };
    let pending = TextLayout.#labelBands(description, technology, widest, lines);
    while (
      TextLayout.#stackHeight(pending) > tallest &&
      (lines.technology > 1 || lines.description > 1)
    ) {
      if (lines.technology > 1) lines.technology -= 1;
      else lines.description -= 1;
      pending = TextLayout.#labelBands(description, technology, widest, lines);
    }
    return { width: widest, pending };
  }

  static #labelBands(
    description: string | undefined,
    technology: string | undefined,
    width: number,
    lines: { readonly description: number; readonly technology: number },
  ): PendingBand[] {
    const pending: PendingBand[] = [];
    if (description !== undefined) {
      const font = RELATIONSHIP_FONTS.description;
      pending.push({
        band: "description",
        field: "description",
        font,
        fitted: new TextWrap(font).balanced(
          new TextWrap(font).fitLines(description, width, lines.description),
          description,
          width,
        ),
        text: description,
        role: "cd-c-fill-text",
        minimumLines: 0,
        gapBefore: 0,
      });
    }
    if (technology !== undefined) {
      const font = RELATIONSHIP_FONTS.technology;
      const flat = TextWrap.withoutLineBreaks(technology);
      pending.push({
        band: "technology",
        field: "technology",
        font,
        fitted: new TextWrap(font).balanced(
          new TextWrap(font).fitLines(flat, width, lines.technology),
          flat,
          width,
        ),
        text: technology,
        role: "cd-c-fill-text-leise",
        minimumLines: 1,
        gapBefore: RELATIONSHIP_LABEL.gap,
      });
    }
    return pending;
  }

  /** A tooltip shows the text as one paragraph per explicit line break. */
  static #tooltipText(text: string): string {
    return text
      .split(/\r\n|\r|\n|\\n/)
      .map((line) => line.trim())
      .filter((line) => line !== "")
      .join("\n");
  }

  static #centredIn(box: Box, width: number, height: number): Box {
    return {
      x: box.x + (box.width - width) / 2,
      y: box.y + (box.height - height) / 2,
      width,
      height,
    };
  }

  /** A boundary's caption at its bottom left (SPEC 6.5): the name, and the type line below it. */
  static ofBoundary(boundary: SceneBoundary): TextLayout {
    const { x, y, width, height } = boundary.box;
    const inset = BOUNDARY_CAPTION.inset;
    const maxWidth = Math.max(0, width - 2 * inset);
    const pending: PendingBand[] = [
      {
        band: "name",
        field: "name",
        font: BOUNDARY_FONTS.name,
        fitted: new TextWrap(BOUNDARY_FONTS.name).singleLine(boundary.name, maxWidth),
        text: boundary.name,
        role: "cd-c-fill-text",
        minimumLines: 1,
        gapBefore: 0,
      },
    ];
    if (boundary.typeLine.trim() !== "") {
      pending.push({
        band: "type",
        field: undefined,
        font: BOUNDARY_FONTS.type,
        fitted: new TextWrap(BOUNDARY_FONTS.type).singleLine(boundary.typeLine, maxWidth),
        text: boundary.typeLine,
        role: "cd-c-fill-text-leise",
        minimumLines: 1,
        gapBefore: BOUNDARY_CAPTION.gap,
      });
    }
    const top = y + height - inset - TextLayout.#stackHeight(pending);
    // The caption band takes the boundary's clicks (SPEC 6.5): at least the layout's 40, and always
    // the whole caption with a margin above it.
    const band = Math.min(height, Math.max(BOUNDARY_CAPTION.band, y + height - top + 4));
    return new TextLayout({
      area: { x, y: y + height - band, width, height: band },
      bands: TextLayout.#placeBands(
        pending,
        { x: x + inset, top, width: maxWidth },
        "start",
        TextLayout.selfSetTextColour(boundary.style),
      ),
      backing: undefined,
    });
  }

  /** A group's name at its top left (SPEC 6.5). */
  static ofGroup(group: SceneGroup): TextLayout {
    const { x, y, width } = group.box;
    const maxWidth = Math.max(0, width - 2 * GROUP_CAPTION.inset);
    const pending: PendingBand[] = [
      {
        band: "name",
        field: undefined,
        font: GROUP_FONT,
        fitted: new TextWrap(GROUP_FONT).singleLine(group.name, maxWidth),
        text: group.name,
        role: "cd-c-fill-text-leise",
        minimumLines: 1,
        gapBefore: 0,
      },
    ];
    return new TextLayout({
      area: group.box,
      bands: TextLayout.#placeBands(
        pending,
        { x: x + GROUP_CAPTION.inset, top: y + GROUP_CAPTION.top, width: maxWidth },
        "start",
        undefined,
      ),
      backing: undefined,
    });
  }

  /** The title block (SPEC 6.5): one title line, at most two description lines, 62 high. */
  static ofTitle(title: Scene["title"]): TextLayout {
    const { x, y, width } = title.box;
    const pending: PendingBand[] = [
      {
        band: "title",
        field: undefined,
        font: TITLE_FONTS.title,
        fitted: new TextWrap(TITLE_FONTS.title).singleLine(title.text, width),
        text: title.text,
        role: "cd-c-fill-text",
        minimumLines: 1,
        gapBefore: 0,
      },
    ];
    if (title.description.trim() !== "") {
      pending.push({
        band: "description",
        field: undefined,
        font: TITLE_FONTS.description,
        fitted: new TextWrap(TITLE_FONTS.description).fitLines(
          title.description,
          width,
          TITLE_BLOCK.descriptionLines,
        ),
        text: title.description,
        role: "cd-c-fill-text-leise",
        minimumLines: 0,
        gapBefore: TITLE_BLOCK.gap,
      });
    }
    return new TextLayout({
      area: title.box,
      bands: TextLayout.#placeBands(pending, { x, top: y, width }, "start", undefined),
      backing: undefined,
    });
  }

  /**
   * The band under a point (diagram coordinates), for the label editor's double-click (SPEC 5.5,
   * Context Maps' band hit test): a band spans its layout's whole width, so a click beside a short
   * line still picks it. Undefined between and outside the bands.
   */
  bandAt(point: Point): TextBand | undefined {
    if (point.x < this.area.x || point.x > this.area.x + this.area.width) return undefined;
    return this.bands.find(
      (band) => point.y >= band.box.y && point.y <= band.box.y + band.box.height,
    );
  }
}

interface PendingBand {
  readonly band: TextBandName;
  readonly field: FieldName | undefined;
  readonly font: TextFont;
  readonly fitted: FittedLines;
  /** What the band shows when nothing is cut: its tooltip once something is. */
  readonly text: string;
  readonly role: TextRole;
  /** Lines the band takes even when it has none: an empty name keeps its place for the editor. */
  readonly minimumLines: number;
  readonly gapBefore: number;
}

const elementLayouts = new WeakMap<
  SceneElement,
  { readonly generation: number; readonly layout: TextLayout }
>();

const labelLayouts = new WeakMap<
  SceneRelationship,
  { readonly generation: number; readonly layout: TextLayout }
>();

/** The text width a label tries next when its text does not fit. */
const LABEL_WIDTH_STEP = 8;

import type Canvas from "diagram-js/lib/core/Canvas";
import type { Injector } from "didi";
import { C4Document } from "@miragon/c4-dsl";
import type { Box } from "@miragon/c4-schema-model";
import type { DocumentStore } from "../document/index.js";
import type { SceneLookup } from "../draw/index.js";
import type { SceneNotation } from "../model/index.js";
import {
  isElementShape,
  isRelationshipConnection,
  type C4Connection,
  type C4ElementShape,
} from "../model/index.js";
import { TextLayout } from "../draw/index.js";
import { TextMetrics, type TextFont } from "../draw/index.js";
import type { TextBands } from "../draw/index.js";
import {
  ELEMENT_FONTS,
  ELEMENT_GAPS,
  RELATIONSHIP_FONTS,
  RELATIONSHIP_LABEL,
} from "../draw/index.js";
import { ReadOnlyReason } from "./readOnlyReason.js";

/** The fields the label editor writes (SPEC 5.5). */
export type LabelField = "name" | "description" | "technology" | "metadata";

export type LabelTarget = C4ElementShape | C4Connection;

/** The textarea's own padding and 1px border, which the box over the band leaves room for. */
export const PADDING = { x: 4, y: 2 } as const;
export const BORDER = 1;
/** Screen px the focus ring reaches outside the field: 2px out, 3px wide in high contrast. */
const FOCUS_RING_REACH = 5;

interface FieldModel {
  readonly value: string;
  readonly editable: boolean;
}

/**
 * The fields the label editor opens on the canvas: their values, why one cannot be edited, and
 * the band each sits in, from the layout the drawing uses.
 */
export class LabelFields {
  readonly #canvas: Canvas;
  readonly #injector: Injector;

  constructor(canvas: Canvas, injector: Injector) {
    this.#canvas = canvas;
    this.#injector = injector;
  }

  readOnlyReasonOf(target: LabelTarget, field: LabelField): string | undefined {
    const parse = this.#injector.get<DocumentStore>("c4Document").current().parse;
    const { workspace } = parse;
    if (isElementShape(target)) {
      const element = workspace.elements.find((candidate) => candidate.id === target.c4.id);
      if (!element) return undefined;
      const fits =
        field === "technology"
          ? element.kind === "container" || element.kind === "component"
          : field === "metadata"
            ? element.kind === "custom"
            : true;
      return fits
        ? new ReadOnlyReason(C4Document.of(parse)).of(
            element.id,
            field,
            element.fields[field],
            undefined,
          )
        : undefined;
    }
    const relationship = workspace.relationships.find(
      (candidate) => candidate.canvasKey === target.c4.key,
    );
    if (!relationship) return undefined;
    if (relationship.implied) {
      const origin = workspace.relationships.find(
        (candidate) => candidate.key !== undefined && candidate.key === relationship.impliedBy,
      );
      const name = (id: string) =>
        workspace.elements.find((element) => element.id === id)?.name ?? id;
      return origin
        ? `Comes from ${name(origin.sourceId)} → ${name(origin.destinationId)}. Edit it there.`
        : "Comes from a relationship between the elements inside. Edit it there.";
    }
    if (field !== "description" && field !== "technology") return undefined;
    return new ReadOnlyReason(C4Document.of(parse)).of(
      undefined,
      field,
      relationship.fields[field],
      relationship.bulk ? "relationship" : undefined,
    );
  }

  fieldModel(target: LabelTarget, field: LabelField): FieldModel | undefined {
    const { workspace } = this.#injector.get<DocumentStore>("c4Document").current().parse;
    if (isElementShape(target)) {
      const element = workspace.elements.find((candidate) => candidate.id === target.c4.id);
      if (!element) return undefined;
      const fits =
        field === "technology"
          ? element.kind === "container" || element.kind === "component"
          : field === "metadata"
            ? element.kind === "custom"
            : true;
      return { value: element[field], editable: fits && element.fields[field].editable };
    }
    const relationship = workspace.relationships.find(
      (candidate) => candidate.canvasKey === target.c4.key,
    );
    if (!relationship || relationship.implied || relationship.bulk) return undefined;
    if (field !== "description" && field !== "technology") return undefined;
    return { value: relationship[field], editable: relationship.fields[field].editable };
  }

  layoutOf(target: LabelTarget): TextLayout | undefined {
    const lookup = this.#injector.get<SceneLookup>("c4SceneLookup", false);
    if (!lookup) return undefined;
    if (isElementShape(target)) {
      const element = lookup.element(target);
      return element && TextLayout.ofElement(element);
    }
    const relationship = lookup.relationship(target);
    return relationship && TextLayout.ofRelationshipLabel(relationship);
  }

  /** The band the field shows, or where it would go when it shows nothing yet. */
  fieldBox(target: LabelTarget, field: LabelField): { box: Box; font: TextFont } {
    const layout = this.layoutOf(target);
    const bandName =
      field === "technology" || field === "metadata"
        ? isElementShape(target)
          ? "type"
          : "technology"
        : field;
    const font = this.#fontOf(target, field);
    const band = layout?.bands.find((candidate) => candidate.band === bandName);
    if (band) return { box: band.box, font: band.font };
    const height = new TextMetrics(font).lineHeight();
    if (!layout) {
      const { x, y, width } = this.#canvas.getAbsoluteBBox(target);
      const scale = this.#canvas.viewbox().scale;
      const viewbox = this.#canvas.viewbox();
      return {
        box: { x: viewbox.x + x / scale, y: viewbox.y + y / scale, width: width / scale, height },
        font,
      };
    }
    const { area } = layout;
    const last = layout.bands.at(-1);
    if (isRelationshipConnection(target))
      return { box: this.#labelSlot(layout, field, height), font };
    const below = last ? last.box.y + last.box.height + ELEMENT_GAPS.beforeDescription : area.y;
    const y = Math.min(below, area.y + area.height - height);
    return { box: { x: area.x, y: Math.max(area.y, y), width: area.width, height }, font };
  }

  /**
   * Where a relationship's empty field goes: next to the band it has, which stays readable (the
   * description above the technology), else in the middle of the label box. Unlike an element's,
   * a label box is no bound: the field may reach past it. The field's padding, border and focus
   * ring keep clear of the band, at every zoom.
   */
  #labelSlot(layout: TextBands, field: LabelField, height: number): Box {
    const { area } = layout;
    const { gap, padding } = RELATIONSHIP_LABEL;
    const shown = layout.bands[0];
    const x = shown?.box.x ?? area.x + padding;
    const width = shown?.box.width ?? area.width - 2 * padding;
    if (!shown) return { x, y: area.y + (area.height - height) / 2, width, height };
    const clearance = gap + (PADDING.y + BORDER + FOCUS_RING_REACH) / this.#canvas.viewbox().scale;
    const technology = layout.bands.find((band) => band.band === "technology");
    if (field === "description" && technology) {
      return { x, y: technology.box.y - clearance - height, width, height };
    }
    const last = layout.bands.at(-1)!;
    return { x, y: last.box.y + last.box.height + clearance, width, height };
  }

  #fontOf(target: LabelTarget, field: LabelField): TextFont {
    if (isRelationshipConnection(target)) {
      return field === "technology"
        ? RELATIONSHIP_FONTS.technology
        : RELATIONSHIP_FONTS.description;
    }
    if (field === "name") return ELEMENT_FONTS.name;
    return field === "description" ? ELEMENT_FONTS.description : ELEMENT_FONTS.type;
  }

  /** Whether the drawing would end `text` in an ellipsis, by the layout the drawing uses. */
  wouldBeShortened(target: LabelTarget, field: LabelField, text: string): boolean {
    const lookup = this.#injector.get<SceneLookup>("c4SceneLookup", false);
    if (!lookup || text === "") return false;
    if (isRelationshipConnection(target)) {
      const relationship = lookup.relationship(target);
      if (!relationship || (field !== "description" && field !== "technology")) return false;
      const layout = TextLayout.ofRelationshipLabel({ ...relationship, [field]: text });
      return layout.bands.some((band) => band.field === field && band.truncated);
    }
    const element = lookup.element(target);
    if (!element) return false;
    if (field === "name" || field === "description") {
      const layout = TextLayout.ofElement({ ...element, [field]: text });
      return layout.bands.some((band) => band.band === field && band.truncated);
    }
    const { workspace } = this.#injector.get<DocumentStore>("c4Document").current().parse;
    const model = workspace.elements.find((candidate) => candidate.id === element.id);
    const notation = this.#injector.get<SceneNotation>("c4Notation", false);
    if (!model || !notation) return false;
    const typeLine = notation.typeLine({ ...model, [field]: text }, workspace.terminology);
    const layout = TextLayout.ofElement({ ...element, typeLine });
    return layout.bands.some((band) => band.band === "type" && band.truncated);
  }
}

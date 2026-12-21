import type { ParseResult } from "@miragon/c4-dsl";
import type { ViewGeometry } from "@miragon/c4-layout";
import {
  groupKey,
  type AutoLayout,
  type Box,
  type ElementId,
  type FieldName,
  type ModelElement,
  type Point,
  type Relationship,
  type ResolvedElementStyle,
  type Size,
  type StoredLayout,
  type ViewCatalog,
  type ViewEntry,
  type ViewKey,
  type ViewMembers,
  type Workspace,
} from "@miragon/c4-schema-model";
import type { C4Engine } from "../engine/index.js";
import { legendRows } from "../legend/index.js";
import { TextEstimate } from "../draw/index.js";
import { TITLE_FONTS, LabelReach } from "../draw/index.js";
import type { SceneNotation } from "../model/index.js";
import type {
  Scene,
  SceneBoundary,
  SceneElement,
  SceneGroup,
  SceneRelationship,
} from "../model/index.js";

/** What a draft or an implicit view is drawn with: `autoLayout tb 300 160` (SPEC 4.2, 4.3). */
export const DRAFT_AUTO_LAYOUT: AutoLayout = {
  rankDirection: "tb",
  rankSeparation: 300,
  nodeSeparation: 160,
  edgeSeparation: 50,
  vertices: false,
};

/** Fixed, so the content bounds do not depend on the fonts (SPEC 6.5). */
const TITLE_HEIGHT = 62;
const TITLE_MIN_WIDTH = 320;
/** SPEC 4.3: fixed, never measured. */
const LABEL_SIZE: Size = { width: 160, height: 48 };

const EMPTY_LAYOUT: StoredLayout = {
  elements: new Map(),
  relationships: new Map(),
  unmatched: [],
  malformed: [],
};

const FIELDS: readonly FieldName[] = [
  "name",
  "description",
  "technology",
  "metadata",
  "tags",
  "url",
];

export class SceneBuild {
  readonly #workspace: Workspace;
  readonly #catalog: ViewCatalog;
  readonly #view: ViewEntry;
  readonly #members: ViewMembers;
  readonly #elementsById: ReadonlyMap<ElementId, ModelElement>;
  readonly #engine: C4Engine;
  readonly #notation: SceneNotation;

  private constructor(
    parse: ParseResult,
    viewKey: ViewKey,
    engine: C4Engine,
    notation: SceneNotation,
  ) {
    const { workspace } = parse;
    this.#workspace = workspace;
    this.#catalog = engine.catalog(workspace);
    this.#view = this.#catalog.resolve(viewKey) ?? this.#catalog.defaultView();
    this.#members = engine.members(workspace, this.#view);
    this.#elementsById = new Map(workspace.elements.map((element) => [element.id, element]));
    this.#engine = engine;
    this.#notation = notation;
  }

  /** What the canvas draws for `view` of `parse`: a pure function of the two (SPEC 6.1). */
  static of(
    parse: ParseResult,
    viewKey: ViewKey,
    engine: C4Engine,
    notation: SceneNotation,
  ): Scene {
    return new SceneBuild(parse, viewKey, engine, notation).#scene();
  }

  #scene(): Scene {
    const workspace = this.#workspace;
    const view = this.#view;
    const relationshipsByKey = new Map(
      workspace.relationships.map((relationship) => [relationship.canvasKey, relationship]),
    );
    const memberElements = this.#members.elements.flatMap((id) => this.#elementsById.get(id) ?? []);
    const styles = new Map(
      memberElements.map((element) => [
        element.id,
        this.#notation.elementStyle(element, workspace.styles),
      ]),
    );
    const memberRelationships = this.#members.relationships.flatMap(
      (key) => relationshipsByKey.get(key) ?? [],
    );
    const geometry = this.#layout(memberElements, styles, memberRelationships);
    const elements = this.#elements(memberElements, styles, geometry);
    const boundaries = this.#boundaries(geometry);
    const groups = this.#groups(geometry);
    const boxes = new Map(elements.map((element) => [element.id, element.box]));
    const relationships = this.#relationships(memberRelationships, boxes, geometry);
    const vertices = new Map(
      relationships.map((relationship) => [relationship.canvasKey, relationship.vertices]),
    );
    const drawn = [...elements.map(({ box }) => box), ...boundaries.map(({ box }) => box)];
    const title = {
      text: view.title,
      description: view.definition?.description ?? "",
      box: SceneBuild.#titleBox(geometry.title, drawn, view.title),
    };
    const scene: Scene = {
      view,
      title,
      boundaries,
      groups,
      elements,
      relationships,
      boxes,
      vertices,
      contentBounds:
        drawn.length === 0
          ? undefined
          : SceneBuild.#unionOf([
              ...drawn,
              ...groups.map(({ box }) => box),
              ...relationships.flatMap((relationship) => [
                relationship.labelBox,
                ...(SceneBuild.#drawsLabel(relationship)
                  ? [new LabelReach(relationship.labelBox).box()]
                  : []),
                ...relationship.route.map(SceneBuild.#pointBox),
              ]),
              title.box,
            ]),
      legend: [],
    };
    // The legend reads the scene it describes, so it never drifts from what the canvas draws.
    return { ...scene, legend: legendRows(scene) };
  }

  #layout(
    memberElements: readonly ModelElement[],
    styles: ReadonlyMap<ElementId, ResolvedElementStyle>,
    memberRelationships: readonly Relationship[],
  ): ViewGeometry {
    const view = this.#view;
    const stored = view.definition?.layout ?? EMPTY_LAYOUT;
    const sizes = new Map<ElementId, Size>();
    for (const element of memberElements) {
      const style = styles.get(element.id);
      if (!style) continue;
      const box = stored.elements.get(element.id);
      const fallback = this.#notation.defaultSize(style.shape);
      sizes.set(element.id, {
        width: box?.width ?? style.width ?? fallback.width,
        height: box?.height ?? style.height ?? fallback.height,
      });
    }
    return this.#engine.layout({
      members: this.#members,
      sizes,
      stored,
      autoLayout: view.state === "written" ? view.definition?.autoLayout : DRAFT_AUTO_LAYOUT,
      relationshipEnds: new Map(
        memberRelationships.map((relationship) => [
          relationship.canvasKey,
          { sourceId: relationship.sourceId, destinationId: relationship.destinationId },
        ]),
      ),
    });
  }

  #elements(
    memberElements: readonly ModelElement[],
    styles: ReadonlyMap<ElementId, ResolvedElementStyle>,
    geometry: ViewGeometry,
  ): SceneElement[] {
    const workspace = this.#workspace;
    return memberElements.flatMap((element): SceneElement[] => {
      const box = geometry.boxes.get(element.id);
      const style = styles.get(element.id);
      if (!box || !style) return [];
      return [
        {
          id: element.id,
          kind: element.kind,
          box,
          shape: style.shape,
          name: element.name,
          typeLine: this.#notation.typeLine(element, workspace.terminology),
          description: element.description,
          technology: element.technology,
          style,
          editable: SceneBuild.#editableFields(element),
          drill: SceneBuild.#drillOf(element, this.#catalog, workspace),
        },
      ];
    });
  }

  #groups(geometry: ViewGeometry): SceneGroup[] {
    return this.#members.groups.flatMap((group): SceneGroup[] => {
      const key = groupKey(group.scopeId, group.path);
      const box = geometry.groups.get(key);
      if (!box) return [];
      const scope = group.scopeId === undefined ? {} : { scopeId: group.scopeId };
      return [{ key, path: group.path, ...scope, name: group.name, box, depth: group.depth }];
    });
  }

  #relationships(
    memberRelationships: readonly Relationship[],
    boxes: ReadonlyMap<ElementId, Box>,
    geometry: ViewGeometry,
  ): SceneRelationship[] {
    return memberRelationships.flatMap((relationship): SceneRelationship[] => {
      const source = boxes.get(relationship.sourceId);
      const destination = boxes.get(relationship.destinationId);
      if (!source || !destination) return [];
      return [
        {
          canvasKey: relationship.canvasKey,
          key: relationship.key,
          sourceId: relationship.sourceId,
          destinationId: relationship.destinationId,
          vertices: geometry.vertices.get(relationship.canvasKey) ?? [],
          route: geometry.routes.get(relationship.canvasKey) ?? [],
          description: relationship.description,
          technology: relationship.technology,
          implied: relationship.implied,
          labelBox:
            geometry.labelBoxes.get(relationship.canvasKey) ??
            SceneBuild.#labelBoxBetween(source, destination),
          style: this.#notation.relationshipStyle(relationship, this.#workspace.styles),
        },
      ];
    });
  }

  static #editableFields(element: ModelElement): Readonly<Record<FieldName, boolean>> {
    return Object.fromEntries(
      FIELDS.map((field) => [field, element.fields[field].editable]),
    ) as Record<FieldName, boolean>;
  }

  static #drillOf(
    element: ModelElement,
    catalog: ViewCatalog,
    workspace: Workspace,
  ): SceneElement["drill"] {
    if (element.kind !== "softwareSystem" && element.kind !== "container") return undefined;
    const target = catalog.childOf(element.id);
    if (!target) return undefined;
    const childCount = workspace.elements.filter((child) => child.parentId === element.id).length;
    return { target: target.key, childCount };
  }

  #boundaries(geometry: ViewGeometry): SceneBoundary[] {
    const workspace = this.#workspace;
    const notation = this.#notation;
    return this.#members.boundaries.flatMap((boundary): SceneBoundary[] => {
      const element = this.#elementsById.get(boundary.elementId);
      const box = geometry.boundaries.get(boundary.elementId);
      if (!element || !box) return [];
      if (element.kind !== "softwareSystem" && element.kind !== "container") return [];
      return [
        {
          id: element.id,
          box,
          name: element.name,
          typeLine: notation.typeLine(element, workspace.terminology),
          style: notation.boundaryStyle(element.kind, workspace.styles),
          depth: boundary.depth,
        },
      ];
    });
  }

  /**
   * At the layout's anchor, as wide as the content, at least `TITLE_MIN_WIDTH`, and as wide as the
   * title can be drawn, by an estimate that needs no font: the bounds stay put when Geist arrives,
   * and the title line is not cut short.
   */
  static #titleBox(anchor: Point, drawn: readonly Box[], title: string): Box {
    const content = drawn.length === 0 ? undefined : SceneBuild.#unionOf(drawn);
    return {
      x: anchor.x,
      y: anchor.y,
      width: Math.max(
        TITLE_MIN_WIDTH,
        content?.width ?? 0,
        new TextEstimate(TITLE_FONTS.title).widestTextWidth(title),
      ),
      height: TITLE_HEIGHT,
    };
  }

  /** Whether the label shows any text, so its ground may grow to the label's reach. */
  static #drawsLabel(relationship: SceneRelationship): boolean {
    const { style } = relationship;
    return (
      (style.description && relationship.description.trim() !== "") ||
      (style.metadata && relationship.technology.trim() !== "")
    );
  }

  static #labelBoxBetween(source: Box, destination: Box): Box {
    const x = (source.x + source.width / 2 + destination.x + destination.width / 2) / 2;
    const y = (source.y + source.height / 2 + destination.y + destination.height / 2) / 2;
    return { x: x - LABEL_SIZE.width / 2, y: y - LABEL_SIZE.height / 2, ...LABEL_SIZE };
  }

  static #pointBox(point: Point): Box {
    return { x: point.x, y: point.y, width: 0, height: 0 };
  }

  static #unionOf(boxes: readonly Box[]): Box {
    const left = Math.min(...boxes.map(({ x }) => x));
    const top = Math.min(...boxes.map(({ y }) => y));
    const right = Math.max(...boxes.map(({ x, width }) => x + width));
    const bottom = Math.max(...boxes.map(({ y, height }) => y + height));
    return { x: left, y: top, width: right - left, height: bottom - top };
  }
}

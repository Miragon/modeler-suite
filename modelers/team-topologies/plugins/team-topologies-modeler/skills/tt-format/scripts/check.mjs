#!/usr/bin/env node
// Checks a Team Topologies Modeler file (.tt / .ttm.json) without any dependency: the schema the
// modeler enforces on open, the references it resolves, and the layout mistakes that make a
// generated diagram unreadable. It also spells out which teams every interaction connects, because
// in this notation that relationship exists only in where the interaction lies.
//
// Usage: node check.mjs <file>... [--write] [--strict]
//   --write   rewrite each file in the canonical form the modeler saves (only if it has no errors)
//   --strict  exit non-zero on warnings too

import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const DOCUMENT_VERSION = 3;

// Only a version 1 file drew interactions as edges, so only there does the modeler drop an
// interaction without geometry; from version 2 on it refuses the file.
const EDGE_INTERACTIONS_VERSION = 1;

export const TEAM_TYPES = {
  "stream-aligned": {
    label: "Stream-aligned",
    defaultSize: { width: 240, height: 96 },
    minSize: { width: 140, height: 64 },
  },
  enabling: {
    label: "Enabling",
    defaultSize: { width: 120, height: 200 },
    minSize: { width: 80, height: 120 },
  },
  "complicated-subsystem": {
    label: "Complicated Subsystem",
    defaultSize: { width: 170, height: 150 },
    minSize: { width: 110, height: 100 },
  },
  platform: {
    label: "Platform",
    defaultSize: { width: 380, height: 130 },
    minSize: { width: 200, height: 90 },
  },
};

export const INTERACTION_MODES = {
  collaboration: {
    label: "Collaboration",
    defaultSize: { width: 112, height: 72 },
    minSize: { width: 60, height: 44 },
  },
  "x-as-a-service": {
    label: "X-as-a-Service",
    defaultSize: { width: 88, height: 78 },
    minSize: { width: 54, height: 48 },
  },
  facilitating: {
    label: "Facilitating",
    defaultSize: { width: 84, height: 84 },
    minSize: { width: 48, height: 48 },
  },
};

export const FLOW = {
  label: "Flow of change",
  defaultSize: { width: 520, height: 64 },
  minSize: { width: 160, height: 36 },
};

export const ANNOTATION = {
  label: "Annotation",
  defaultSize: { width: 200, height: 64 },
  minSize: { width: 60, height: 30 },
};

// Mirrors the renderer's stacking (TtZOrder): a team only stays visible inside another team if it
// is painted later, i.e. sits in a higher tier or comes later in the file within the same tier.
const TEAM_STACKING_TIER = {
  "stream-aligned": 1,
  platform: 1,
  "complicated-subsystem": 2,
  enabling: 3,
};

// Mirrors the renderer's label layout (draw/label-layout.ts). The canvas wraps by the measured
// widths of Geist's glyphs; Node has no canvas, so this estimates every character at 0.58 em. That
// errs wide for mixed-case text, which then warns a little before the canvas runs out of room, and
// narrow for text in capitals (about 0.74 em), whose overflow it may miss.
const LABEL_INSET = 10;
const ANNOTATION_PADDING = { left: 10, right: 6, top: 6, bottom: 6 };
const LINE_HEIGHT = 1.2;
const AVERAGE_CHARACTER_WIDTH = 0.58;
const FONT_SIZE = { team: 13.5, interaction: 11, flow: 11, annotation: 12 };
// The renderer sets labels with dominant-baseline "central"; the letters sit on the alphabetic
// baseline about this fraction of the font size lower, where the triangle is already wider.
const BASELINE_BELOW_CENTRE = 0.3;

// Stacked stream-aligned lanes sit 30px apart in the documented grid, while separate groups of
// lanes (business areas, value streams) start ≥ 120px apart; a wider gap therefore starts another
// group that the platform's one triangle does not reach. In hundredths of a pixel, as a Box has its edges.
const MAX_STACKED_LANE_GAP = 60 * 100;

// Over more teams than this an interaction is read as it lies, whatever is drawn around what.
const CROWD = 16;

const HEX_COLOUR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

/** The file's collections, each with the kind of its elements. */
const COLLECTIONS = {
  nodes: "team",
  interactions: "interaction",
  flows: "flow",
  annotations: "annotation",
};
const DOCUMENT_KEYS = ["version", "title", ...Object.keys(COLLECTIONS)];
const REQUIRED_KEYS = {
  team: ["id", "type", "label"],
  interaction: ["id", "mode"],
  flow: ["id"],
  annotation: ["id", "text"],
};
const OPTIONAL_KEYS = {
  team: ["description", "fill", "stroke"],
  interaction: ["label", "fill", "stroke"],
  flow: ["label"],
  annotation: ["attachedTo"],
};
const ELEMENT_KEYS = Object.fromEntries(
  Object.values(COLLECTIONS).map((kind) => [
    kind,
    [...REQUIRED_KEYS[kind], "position", "size", ...OPTIONAL_KEYS[kind]],
  ]),
);

const UNTITLED = "Untitled team topology";
const UNKNOWN_FIELD = "unknown field; the modeler ignores it and keeps it on save";

// Parts of a diagram the file never lists take these ids, so no element may use them.
const DIAGRAM_ROOT_ID = "tt-root";
const ENGINE_ROOT_ID_PREFIX = "__implicitroot";

// The modeler refuses deeper files, the document counting as the first level: its serializer and
// JSON tools descend one call per level and overflow the stack a few thousand levels down.
export const MAX_NESTING_DEPTH = 100;
// The modeler reports no more: one wide array beyond the limit would give millions of errors.
const MAX_NESTING_ERRORS = 100;

/**
 * A rectangle on the canvas, its edges in hundredths of a pixel: the format keeps two decimals. As whole
 * numbers they are exact, and so is a gap between two; in pixels 306.04 - 246.04 is a hair over 60.
 */
class Box {
  constructor({ left, top, right, bottom }) {
    this.left = left;
    this.top = top;
    this.right = right;
    this.bottom = bottom;
  }

  static of({ position, size }) {
    const [left, top] = [position.x, position.y].map(Box.#hundredths);
    const [width, height] = [size.width, size.height].map(Box.#hundredths);
    return new Box({ left, top, right: left + width, bottom: top + height });
  }

  static #hundredths(pixels) {
    return Math.round(pixels * 100);
  }

  get width() {
    return this.right - this.left;
  }

  get height() {
    return this.bottom - this.top;
  }

  /** A box of a size in pixels on the centre of this one. */
  centred({ width, height }) {
    const beside = (this.width - Box.#hundredths(width)) / 2;
    const above = (this.height - Box.#hundredths(height)) / 2;
    return new Box({
      left: this.left + beside,
      top: this.top + above,
      right: this.right - beside,
      bottom: this.bottom - above,
    });
  }

  isAlignedWith(other) {
    return Math.min(this.right, other.right) > Math.max(this.left, other.left);
  }

  overlaps(other) {
    return (
      this.isAlignedWith(other) &&
      Math.min(this.bottom, other.bottom) > Math.max(this.top, other.top)
    );
  }

  contains(inner) {
    return (
      this.left <= inner.left &&
      this.top <= inner.top &&
      this.right >= inner.right &&
      this.bottom >= inner.bottom
    );
  }

  /** Whether it is drawn around `inner`; two equal boxes are not drawn around each other. */
  surrounds(inner) {
    return this.contains(inner) && !inner.contains(this);
  }
}

/** One direction of the canvas, by the names a box has for its edges. */
class Axis {
  constructor({ arrangement, start, end }) {
    this.arrangement = arrangement;
    this.start = start;
    this.end = end;
  }

  /** Negative where the two boxes share an extent, 0 where they touch. */
  gapBetween(first, second) {
    return (
      Math.max(first[this.start], second[this.start]) - Math.min(first[this.end], second[this.end])
    );
  }

  centreOf({ box }) {
    return (box[this.start] + box[this.end]) / 2;
  }
}

const DOWN = new Axis({ arrangement: "stacked", start: "top", end: "bottom" });
const ACROSS = new Axis({ arrangement: "side-by-side", start: "left", end: "right" });

/** A label's text wrapped into its shape, by the estimated width of its characters. */
class WrappedLabel {
  #fontSize;
  #maxCharacters;

  constructor(text, maxWidth, fontSize) {
    this.#fontSize = fontSize;
    this.#maxCharacters = Math.max(
      4,
      Math.floor(Math.max(maxWidth, 1) / (fontSize * AVERAGE_CHARACTER_WIDTH)),
    );
    this.lines = this.#wrap(text);
  }

  get maxCharacters() {
    return this.#maxCharacters;
  }

  get longestLine() {
    return Math.max(0, ...this.lines.map((line) => line.length));
  }

  get characterWidth() {
    return this.#fontSize * AVERAGE_CHARACTER_WIDTH;
  }

  get lineHeight() {
    return this.#fontSize * LINE_HEIGHT;
  }

  get height() {
    return this.lines.length * this.lineHeight;
  }

  #wrap(text) {
    const lines = text.split(/\r?\n/).flatMap((paragraph) => this.#wrapParagraph(paragraph));
    while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
    while (lines.length > 0 && lines[0] === "") lines.shift();
    return lines;
  }

  #wrapParagraph(paragraph) {
    const lines = [];
    let current = "";
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      const candidate = current ? `${current} ${word}` : word;
      if (candidate.length > this.#maxCharacters && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    return [...lines, current];
  }
}

/** A valid element of the document: a team, an interaction, a flow or an annotation. */
class DiagramElement {
  constructor(element, kind) {
    this.kind = kind;
    this.id = element.id;
    this.type = element.type;
    this.mode = element.mode;
    this.label = element.label;
    this.text = element.text;
    this.attachedTo = element.attachedTo;
    this.size = element.size;
    this.box = Box.of(element);
  }

  static compareIds(first, second) {
    return first.id < second.id ? -1 : first.id > second.id ? 1 : 0;
  }

  get name() {
    return `"${this.label || this.id}"`;
  }

  get minSize() {
    if (this.kind === "team") return TEAM_TYPES[this.type].minSize;
    if (this.kind === "interaction") return INTERACTION_MODES[this.mode].minSize;
    return this.kind === "flow" ? FLOW.minSize : ANNOTATION.minSize;
  }

  /** What the canvas paints of a team's label, which it centres in the shape. */
  get labelBox() {
    const { width, fontSize } = this.#labelArea;
    const label = new WrappedLabel(this.label, width, fontSize);
    return this.box.centred({
      width: Math.min(width, label.longestLine * label.characterWidth),
      height: label.height,
    });
  }

  describe() {
    if (this.kind === "team") return `team "${this.label}" (${this.id})`;
    if (this.kind === "interaction") return `${this.mode} ${this.id}`;
    return `${this.kind} ${this.id}`;
  }

  /** What is wrong with the shape itself, whatever stands around it. */
  problems() {
    return [this.#sizeProblem(), this.#labelProblem()].filter((problem) => problem !== undefined);
  }

  #sizeProblem() {
    const { size, minSize } = this;
    if (size.width >= minSize.width && size.height >= minSize.height) return undefined;
    return `${this.describe()}: ${size.width}×${size.height} is below the minimum ${minSize.width}×${minSize.height}; the editor cannot resize it that small`;
  }

  #labelProblem() {
    const text = this.kind === "annotation" ? this.text : this.label;
    if (!text) return undefined;
    const { width, height, fontSize } = this.#labelArea;
    const label = new WrappedLabel(text, width, fontSize);
    if (label.height > height) {
      return `${this.describe()}: text wraps to ${label.lines.length} lines (~${Math.ceil(label.height)}px) but the shape is ${height}px high; enlarge it or shorten the text`;
    }
    if (label.longestLine > label.maxCharacters) {
      return `${this.describe()}: a word in "${text}" is wider than the shape (~${label.maxCharacters} characters per line); widen it or break the word`;
    }
    if (this.mode !== "x-as-a-service" || this.kind !== "interaction") return undefined;
    if (!this.#runsOverTheTriangle(label, fontSize)) return undefined;
    const capacity = Math.floor(
      this.#triangleWidthAtBaseline(height / 2, fontSize) / label.characterWidth,
    );
    return `${this.describe()}: the label "${text}" runs over the triangle's slanted edges (~${capacity} characters fit on one line); use one short word, enlarge the triangle or explain it in an annotation`;
  }

  get #labelArea() {
    const { width, height } = this.size;
    const fontSize = FONT_SIZE[this.kind];
    if (this.kind === "annotation") {
      const { left, right, top, bottom } = ANNOTATION_PADDING;
      return { width: width - left - right, height: height - top - bottom, fontSize };
    }
    const arrowHeadWidth = this.kind === "flow" ? Math.min(width * 0.16, height * 1.1) : 0;
    return { width: width - arrowHeadWidth - 2 * LABEL_INSET, height, fontSize };
  }

  // The renderer centres a label in the glyph's bounding box, but the triangle narrows towards its
  // tip, so a label that fits the box can still run over the slanted edges.
  #runsOverTheTriangle({ lines, height, lineHeight, characterWidth }, fontSize) {
    const firstLineCentre = (this.size.height - height) / 2 + lineHeight / 2;
    return lines.some(
      (line, index) =>
        line.length * characterWidth >
        this.#triangleWidthAtBaseline(firstLineCentre + index * lineHeight, fontSize),
    );
  }

  #triangleWidthAtBaseline(lineCentre, fontSize) {
    const { width, height } = this.size;
    return (width * (lineCentre + BASELINE_BELOW_CENTRE * fontSize)) / height;
  }
}

/** What the check says about a document: errors, warnings and what the diagram reads as. */
class Findings {
  errors = [];
  warnings = [];
  readings = [];

  error(path, message) {
    this.errors.push({ path, message });
  }

  warn(path, message) {
    this.warnings.push({ path, message });
  }

  read(reading) {
    this.readings.push(reading);
  }
}

/** The levels of a document, walked for what is nested deeper than the modeler accepts. */
class Nesting {
  #open = [];
  // A caller may put one container in several places, or inside itself: walking it again at a
  // level no deeper than before finds nothing new, and would grow exponentially.
  #deepestWalk = new WeakMap();
  #findings;

  constructor(document, findings) {
    this.#findings = findings;
    this.#enter(document);
  }

  // Without recursion, as the files it finds are the ones that overflow a recursive walk.
  check() {
    const { errors } = this.#findings;
    while (this.#open.length > 0 && errors.length < MAX_NESTING_ERRORS) {
      const current = this.#open[this.#open.length - 1];
      if (current.next === current.size) this.#open.pop();
      else this.#visit(current);
    }
  }

  #visit(current) {
    const index = current.next++;
    const key = current.keys === undefined ? index : current.keys[index];
    const entry = current.container[key];
    if (entry === null || typeof entry !== "object") return;
    if (this.#open.length >= MAX_NESTING_DEPTH) {
      this.#findings.error(
        this.#pathTo(key),
        `nested more than ${MAX_NESTING_DEPTH} levels deep; the modeler refuses the file`,
      );
    } else if ((this.#deepestWalk.get(entry) ?? -1) < this.#open.length) {
      this.#enter(entry, key);
    }
  }

  #enter(container, keyInParent) {
    this.#deepestWalk.set(container, this.#open.length);
    const keys = Array.isArray(container) ? undefined : Object.keys(container);
    const size = keys === undefined ? container.length : keys.length;
    this.#open.push({ container, keys, size, next: 0, keyInParent });
  }

  #pathTo(lastKey) {
    const keys = [...this.#open.slice(1).map(({ keyInParent }) => keyInParent), lastKey];
    return keys.reduce((label, key) => {
      if (typeof key === "number") return `${label}[${key}]`;
      return label ? `${label}.${key}` : key;
    }, "");
  }
}

/** One element as the file has it, held against the schema of its kind. */
class ElementCheck {
  #element;
  #kind;
  #path;
  #findings;

  constructor(element, kind, path, findings) {
    this.#element = element;
    this.#kind = kind;
    this.#path = path;
    this.#findings = findings;
  }

  static isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }

  /** The element, or undefined when it has an error. */
  result() {
    if (!ElementCheck.isObject(this.#element)) {
      this.#findings.error(this.#path, "must be an object");
      return undefined;
    }
    const errorCountBefore = this.#findings.errors.length;
    if (typeof this.#element.id !== "string" || this.#element.id.length === 0) {
      this.#fail("id", "must be a non-empty string");
    }
    this.#checkFieldsOfKind();
    this.#checkPosition();
    this.#checkSize();
    for (const key of Object.keys(this.#element)) {
      if (!ELEMENT_KEYS[this.#kind].includes(key)) {
        this.#findings.warn(`${this.#path}.${key}`, UNKNOWN_FIELD);
      }
    }
    return this.#findings.errors.length === errorCountBefore
      ? new DiagramElement(this.#element, this.#kind)
      : undefined;
  }

  #fail(field, message) {
    this.#findings.error(`${this.#path}.${field}`, message);
  }

  #checkFieldsOfKind() {
    if (this.#kind === "team") {
      this.#checkOneOf("type", TEAM_TYPES);
      this.#checkString("label");
      this.#checkOptionalString("description");
      this.#checkOptionalColours();
    } else if (this.#kind === "interaction") {
      this.#checkOneOf("mode", INTERACTION_MODES);
      this.#checkOptionalString("label");
      this.#checkOptionalColours();
    } else if (this.#kind === "flow") {
      this.#checkOptionalString("label");
    } else {
      this.#checkString("text");
      this.#checkAttachment();
    }
  }

  #checkOneOf(field, specs) {
    if (!Object.hasOwn(specs, this.#element[field])) {
      this.#fail(field, `must be one of ${Object.keys(specs).join(", ")}`);
    }
  }

  #checkString(field) {
    if (typeof this.#element[field] !== "string") this.#fail(field, "must be a string");
  }

  #checkOptionalString(field) {
    if (this.#element[field] !== undefined && typeof this.#element[field] !== "string") {
      this.#fail(field, "must be a string when present");
    }
  }

  #checkOptionalColours() {
    for (const field of ["fill", "stroke"]) {
      const colour = this.#element[field];
      if (colour === undefined || (typeof colour === "string" && HEX_COLOUR.test(colour))) continue;
      // An example of the form in the report, not a colour anything draws.
      // brand-lint-disable-next-line
      this.#fail(field, 'must be a hex colour such as "#ffd966" (3 or 6 digits, no colour names)');
    }
  }

  #checkAttachment() {
    const { attachedTo } = this.#element;
    if (attachedTo !== undefined && !(typeof attachedTo === "string" && attachedTo.length > 0)) {
      this.#fail("attachedTo", "must be a non-empty element id when present");
    }
  }

  #checkPosition() {
    const { position } = this.#element;
    if (!ElementCheck.isObject(position)) {
      this.#fail("position", "must be an object { x, y }");
      return;
    }
    for (const axis of ["x", "y"]) {
      if (!Number.isFinite(position[axis])) this.#fail(`position.${axis}`, "must be a number");
    }
  }

  #checkSize() {
    const { size } = this.#element;
    if (!ElementCheck.isObject(size)) {
      this.#fail("size", "must be an object { width, height }");
      return;
    }
    for (const dimension of ["width", "height"]) {
      if (!Number.isFinite(size[dimension]) || size[dimension] <= 0) {
        this.#fail(`size.${dimension}`, "must be a positive number");
      }
    }
  }
}

/**
 * Where an interaction lies, and the two teams it connects by that: the modeler's own rule
 * (@miragon/team-topologies-schema-model/interactions), written out here because this script
 * travels alone. That package's plugin-check-interactions.sync.test.ts holds the two together.
 */
class InteractionPlace {
  #box;
  #teams;

  constructor(interaction, teams) {
    this.#box = interaction.box;
    this.#teams = teams;
    /** The teams it overlaps, without one drawn around another of them. */
    this.overlaps = this.#partiesUnder();
    const pair = this.overlaps.length > 0 ? this.#seatedPair() : this.#corridor();
    this.seating = "unresolved";
    if (pair) {
      this.seating = this.overlaps.length > 0 ? "seated" : "corridor";
      this.arrangement = pair.axis.arrangement;
      /** The two teams it connects, the upper or the left one first. */
      this.between = pair.teams;
      // The triangle's tip always points up, so the lower team provides.
      const provides = interaction.mode === "x-as-a-service" && pair.axis === DOWN;
      if (provides) this.provider = pair.teams[1];
    }
  }

  /** The two teams it connects, in the file's order. */
  get connected() {
    return this.#teams.filter((team) => this.between?.includes(team));
  }

  /** The place by ids, as the schema model gives an interaction's ends. */
  get ends() {
    const { seating, arrangement, between, provider, overlaps } = this;
    return {
      seating,
      ...(between ? { between: between.map(({ id }) => id), arrangement } : {}),
      ...(provider ? { provider: provider.id } : {}),
      overlaps: overlaps.map(({ id }) => id),
    };
  }

  #partiesUnder() {
    const overlapped = this.#teams.filter((team) => team.box.overlaps(this.#box));
    if (overlapped.length > CROWD) return overlapped;
    return overlapped.filter(
      (candidate) => !overlapped.some((other) => candidate.box.surrounds(other.box)),
    );
  }

  #seatedPair() {
    const [first, second] = this.overlaps;
    if (this.overlaps.length !== 2) return undefined;
    const isStacked =
      DOWN.gapBetween(first.box, second.box) >= ACROSS.gapBetween(first.box, second.box);
    const [axis, beside] = isStacked ? [DOWN, ACROSS] : [ACROSS, DOWN];
    const order =
      axis.centreOf(first) - axis.centreOf(second) ||
      beside.centreOf(first) - beside.centreOf(second);
    return { teams: order <= 0 ? [first, second] : [second, first], axis };
  }

  /** The two teams whose gap it lies in; in a gap both ways, the ones that are closer together. */
  #corridor() {
    const stacked = this.#corridorAlong(DOWN, ACROSS);
    const sideBySide = this.#corridorAlong(ACROSS, DOWN);
    if (!stacked || !sideBySide) return stacked ?? sideBySide;
    if (stacked.width === sideBySide.width) return undefined;
    return stacked.width < sideBySide.width ? stacked : sideBySide;
  }

  /** The nearest team on each side; several at the same distance name none. */
  #corridorAlong(axis, beside) {
    const { start, end } = axis;
    const inLine = this.#teams.filter((team) => beside.gapBetween(team.box, this.#box) < 0);
    const [before, nextBefore] = inLine
      .filter(({ box }) => box[end] <= this.#box[start])
      .sort((first, second) => second.box[end] - first.box[end]);
    const [after, nextAfter] = inLine
      .filter(({ box }) => box[start] >= this.#box[end])
      .sort((first, second) => first.box[start] - second.box[start]);
    if (!before || !after) return undefined;
    if (nextBefore?.box[end] === before.box[end]) return undefined;
    if (nextAfter?.box[start] === after.box[start]) return undefined;
    return { teams: [before, after], axis, width: after.box[start] - before.box[end] };
  }
}

/** The teams of a diagram: how they are stacked, grouped and lined up. */
class TeamLayout {
  #teams;
  #findings;

  constructor(teams, findings) {
    this.#teams = teams;
    this.#findings = findings;
  }

  check() {
    const fileOrder = [...this.#teams].sort(DiagramElement.compareIds);
    fileOrder.forEach((earlier, index) => {
      for (const later of fileOrder.slice(index + 1)) this.#checkPair(earlier, later);
    });
    this.#checkStreamAlignedRows();
  }

  placeOf(interaction) {
    return new InteractionPlace(interaction, this.#teams);
  }

  // A platform under a stack of stream-aligned lanes serves every lane of the stack through the one
  // triangle in the lowest lane, so the lanes above are consumers too.
  lanesStackedAbove(consumer, provider) {
    const reached = new Set([consumer]);
    const pending = [consumer];
    while (pending.length > 0) {
      for (const upper of this.#lanesDirectlyAbove(pending.shift(), provider)) {
        if (reached.has(upper)) continue;
        reached.add(upper);
        pending.push(upper);
      }
    }
    reached.delete(consumer);
    return [...reached].sort(
      (first, second) =>
        second.box.bottom - first.box.bottom || DiagramElement.compareIds(first, second),
    );
  }

  #lanesDirectlyAbove(lane, provider) {
    return this.#teams.filter((upper) => {
      if (upper.type !== "stream-aligned") return false;
      const gap = lane.box.top - upper.box.bottom;
      if (gap < 0 || gap > MAX_STACKED_LANE_GAP) return false;
      if (!upper.box.isAlignedWith(lane.box) || !upper.box.isAlignedWith(provider.box)) {
        return false;
      }
      return this.#isFreeBetween(upper, lane);
    });
  }

  #isFreeBetween(upper, lane) {
    const strip = new Box({
      left: Math.max(lane.box.left, upper.box.left),
      right: Math.min(lane.box.right, upper.box.right),
      top: upper.box.bottom,
      bottom: lane.box.top,
    });
    return !this.#teams.some(
      (team) =>
        team !== lane &&
        team !== upper &&
        team.box.overlaps(strip) &&
        !(team.box.contains(lane.box) && team.box.contains(upper.box)),
    );
  }

  #checkPair(earlier, later) {
    if (!earlier.box.overlaps(later.box)) return;
    if (earlier.box.contains(later.box)) this.#checkGrouping(earlier, later, false);
    else if (later.box.contains(earlier.box)) this.#checkGrouping(later, earlier, true);
    else {
      this.#findings.warn(
        later.id,
        `${earlier.describe()} and ${later.describe()} partly overlap; keep teams apart (~60px) and place an interaction on the gap if they interact`,
      );
    }
  }

  #checkGrouping(outer, inner, outerComesLater) {
    const outerTier = TEAM_STACKING_TIER[outer.type];
    const innerTier = TEAM_STACKING_TIER[inner.type];
    if (outerTier > innerTier || (outerTier === innerTier && outerComesLater)) {
      this.#findings.warn(
        inner.id,
        `${inner.describe()} sits inside ${outer.describe()}, but the outer team is painted on top and hides it; give the outer team an id that sorts before "${inner.id}"`,
      );
      return;
    }
    this.#findings.read(`grouping        ${inner.name} sits inside ${outer.name}`);
    if (inner.box.overlaps(outer.labelBox)) {
      this.#findings.warn(
        inner.id,
        `${inner.describe()} covers the centred label of ${outer.describe()}; keep the grouping's middle free, e.g. place the inner teams in its lower part`,
      );
    }
  }

  #checkStreamAlignedRows() {
    const streamAligned = this.#teams
      .filter((team) => team.type === "stream-aligned")
      .sort(
        (first, second) =>
          first.box.left - second.box.left ||
          first.box.top - second.box.top ||
          DiagramElement.compareIds(first, second),
      );
    streamAligned.forEach((left, index) => {
      for (const right of streamAligned.slice(index + 1)) {
        if (!this.#followOneAnother(left, right)) continue;
        if (this.#shareOnePlatform(left, right)) continue;
        if (this.#hasNeighbourBetween(left, right, streamAligned)) continue;
        this.#findings.warn(
          right.id,
          `${left.name} and ${right.name} sit one after the other along the flow of change (side by side or staggered), which reads as a hand-off; stack stream-aligned teams as parallel lanes, one below the other`,
        );
      }
    });
  }

  // Along the flow of change, two stream-aligned teams that share less than half of their horizontal
  // extent read as consecutive stages, whether they sit in one row or step down like a staircase.
  #followOneAnother(first, second) {
    const verticalGap =
      Math.max(first.box.top, second.box.top) - Math.min(first.box.bottom, second.box.bottom);
    const horizontalOverlap =
      Math.min(first.box.right, second.box.right) - Math.max(first.box.left, second.box.left);
    return (
      verticalGap <= MAX_STACKED_LANE_GAP &&
      horizontalOverlap < Math.min(first.box.width, second.box.width) / 2
    );
  }

  // The teams inside a platform grouping build the platform; they are not stages of the consumers'
  // flow, and the grouping has no room to stack them.
  #shareOnePlatform(first, second) {
    return this.#teams.some(
      (outer) =>
        outer.type === "platform" &&
        outer.box.contains(first.box) &&
        outer.box.contains(second.box),
    );
  }

  #hasNeighbourBetween(left, right, streamAligned) {
    return streamAligned.some(
      (middle) =>
        middle !== left &&
        middle !== right &&
        middle.box.left >= left.box.left &&
        middle.box.right <= right.box.right &&
        this.#followOneAnother(middle, left) &&
        this.#followOneAnother(middle, right),
    );
  }
}

/** The interactions of a diagram: which teams each one relates by where it lies. */
class InteractionLayout {
  #teamLayout;
  #findings;
  #resolved;
  #servedPairs;

  constructor(interactions, teamLayout, findings) {
    this.#teamLayout = teamLayout;
    this.#findings = findings;
    this.#resolved = [...interactions]
      .sort(DiagramElement.compareIds)
      .map((interaction) => ({ interaction, place: teamLayout.placeOf(interaction) }));
    this.#servedPairs = new Set(
      this.#resolved
        .filter(({ place }) => place.provider)
        .map(({ place }) => this.#pairKey(place.provider, place.between[0])),
    );
  }

  check() {
    for (const { interaction, place } of this.#resolved) {
      if (place.seating !== "seated") {
        this.#findings.warn(interaction.id, this.#placeProblem(interaction, place));
      }
      if (place.between) this.#checkRelation(interaction, place);
    }
  }

  #placeProblem(interaction, { seating, overlaps, connected }) {
    if (seating === "corridor") {
      const [first, second] = connected;
      return `${interaction.describe()} lies in the gap between ${first.name} and ${second.name} and overlaps neither; stretch it so that it overlaps both`;
    }
    if (overlaps.length === 0) {
      return `${interaction.describe()} overlaps no team; place it over the boundary between the two teams it relates`;
    }
    if (overlaps.length === 1) {
      return `${interaction.describe()} overlaps only ${overlaps[0].name}; stretch it across the gap so it also overlaps the second team`;
    }
    return `${interaction.describe()} overlaps ${overlaps.length} teams (${overlaps.map(({ name }) => name).join(", ")}); it must overlap exactly the two teams it relates`;
  }

  #checkRelation(interaction, { between, connected, provider }) {
    const label = interaction.label ? `  (${interaction.label})` : "";
    const [first, second] = connected;
    if (interaction.mode !== "x-as-a-service") {
      this.#findings.read(`${interaction.mode.padEnd(15)} ${first.name} ↔ ${second.name}${label}`);
      return;
    }
    if (!provider) {
      this.#findings.warn(
        interaction.id,
        `${interaction.describe()} joins ${first.name} and ${second.name} side by side; the triangle always points up at the consumer, so put the provider below the consumer`,
      );
      return;
    }
    const [consumer] = between;
    this.#findings.read(`x-as-a-service  ${provider.name} → ${consumer.name}${label}`);
    if (provider.type === "platform" && consumer.type === "stream-aligned") {
      this.#readStackedLanes(interaction, provider, consumer);
    }
    const consumerUsuallyProvides =
      consumer.type === "platform" || consumer.type === "complicated-subsystem";
    if (provider.type === "stream-aligned" && consumerUsuallyProvides) {
      this.#findings.warn(
        interaction.id,
        `${interaction.describe()} reads as ${provider.name} providing to the ${consumer.type} team ${consumer.name}; the triangle points up at the consumer, so place the provider below`,
      );
    }
  }

  #readStackedLanes(interaction, provider, consumer) {
    // A lane beside the platform is no part of the stack over it.
    if (!consumer.box.isAlignedWith(provider.box)) return;
    const note = [interaction.label, `stacked above ${consumer.name}`].filter(Boolean).join("; ");
    for (const lane of this.#teamLayout.lanesStackedAbove(consumer, provider)) {
      const pairKey = this.#pairKey(provider, lane);
      if (this.#servedPairs.has(pairKey)) continue;
      this.#servedPairs.add(pairKey);
      this.#findings.read(`x-as-a-service  ${provider.name} → ${lane.name}  (${note})`);
    }
  }

  #pairKey(provider, consumer) {
    return JSON.stringify([provider.id, consumer.id]);
  }
}

/** The elements of a valid document, held against how the canvas draws them. */
class DiagramLayout {
  #elements;
  #findings;

  constructor(elements, findings) {
    this.#elements = elements;
    this.#findings = findings;
  }

  check() {
    for (const element of this.#elements) {
      for (const problem of element.problems()) this.#findings.warn(element.id, problem);
    }
    const teamLayout = new TeamLayout(this.#ofKind("team"), this.#findings);
    teamLayout.check();
    new InteractionLayout(this.#ofKind("interaction"), teamLayout, this.#findings).check();
    this.#checkCoverage();
    for (const annotation of this.#ofKind("annotation")) this.#checkTarget(annotation);
  }

  #ofKind(kind) {
    return this.#elements.filter((element) => element.kind === kind);
  }

  #checkCoverage() {
    const foreground = this.#elements.filter(({ kind }) =>
      ["interaction", "annotation"].includes(kind),
    );
    const others = this.#elements.filter((element) => element.kind !== "flow");
    for (const element of foreground) {
      for (const other of others) {
        if (other === element || this.#mayCover(element, other)) continue;
        if (!element.box.overlaps(other.box)) continue;
        this.#findings.warn(
          element.id,
          `${element.describe()} covers ${other.describe()}; move it into free space`,
        );
      }
    }
  }

  /** Whether the overlap is meant, or reported from the other element's side. */
  #mayCover(element, other) {
    if (element.kind === other.kind) return DiagramElement.compareIds(other, element) < 0;
    return element.kind === "interaction";
  }

  #checkTarget(annotation) {
    const { id, text, attachedTo } = annotation;
    const excerpt = text.length > 40 ? `${text.slice(0, 39)}…` : text;
    if (!attachedTo) {
      this.#findings.read(`annotation      "${excerpt}"`);
      return;
    }
    const target = this.#elements.find((element) => element.id === attachedTo);
    if (!target) {
      this.#findings.warn(
        id,
        `annotation ${id} is attached to unknown id "${attachedTo}"; the modeler drops the connector`,
      );
    } else if (target.kind === "annotation") {
      this.#findings.warn(
        id,
        `annotation ${id} is attached to another annotation; attach it to a team, interaction or flow`,
      );
    } else {
      this.#findings.read(`annotation      "${excerpt}" → ${target.describe()}`);
    }
  }
}

/** A parsed file, held against the schema, the ids and the layout the modeler expects. */
class DocumentCheck {
  #input;
  #findings = new Findings();

  constructor(input) {
    this.#input = input;
  }

  result() {
    this.#check();
    const { errors, warnings, readings } = this.#findings;
    return { errors, warnings, readings };
  }

  #check() {
    if (!ElementCheck.isObject(this.#input)) {
      this.#findings.error("(root)", "the document must be a JSON object");
      return;
    }
    new Nesting(this.#input, this.#findings).check();
    if (this.#findings.errors.length > 0) return;
    this.#checkHeader();
    const elements = Object.entries(COLLECTIONS).flatMap(([key, kind]) =>
      this.#elementsOf(key, kind),
    );
    this.#checkIds(elements);
    if (this.#findings.errors.length > 0) return;
    new DiagramLayout(elements, this.#findings).check();
  }

  #checkHeader() {
    const { version, title } = this.#input;
    if (version !== DOCUMENT_VERSION) {
      this.#findings.warn(
        "version",
        `is ${JSON.stringify(version)}; write ${DOCUMENT_VERSION} (older versions are migrated on open)`,
      );
    }
    if (typeof title !== "string") {
      this.#findings.warn("title", `missing; the modeler shows "${UNTITLED}"`);
    }
    for (const key of Object.keys(this.#input)) {
      if (!DOCUMENT_KEYS.includes(key)) this.#findings.warn(key, UNKNOWN_FIELD);
    }
  }

  #elementsOf(key, kind) {
    const collection = this.#input[key];
    if (collection === undefined) return [];
    if (!Array.isArray(collection)) {
      this.#findings.error(key, "must be an array; the modeler would discard it");
      return [];
    }
    const elements = [];
    collection.forEach((element, index) => {
      const hasId = ElementCheck.isObject(element) && typeof element.id === "string";
      const path = `${key}[${index}]${hasId ? ` (${element.id})` : ""}`;
      if (this.#isDroppedEdge(element, kind)) {
        this.#findings.error(path, "has no position/size; the modeler drops it on open");
        return;
      }
      const checked = new ElementCheck(element, kind, path, this.#findings).result();
      if (checked) elements.push(checked);
    });
    return elements;
  }

  #isDroppedEdge(element, kind) {
    return (
      kind === "interaction" &&
      this.#input.version === EDGE_INTERACTIONS_VERSION &&
      ElementCheck.isObject(element) &&
      !("position" in element && "size" in element)
    );
  }

  #checkIds(elements) {
    const seen = new Set();
    // The canvas draws an annotation's connector as an element of its own.
    const connectorIds = new Map(
      elements
        .filter((element) => element.kind === "annotation")
        .map(({ id }) => [`assoc_${id}`, id]),
    );
    for (const { id } of elements) {
      if (seen.has(id)) {
        this.#findings.error(
          id,
          "duplicate id; ids must be unique across nodes, interactions, flows and annotations",
        );
      }
      seen.add(id);
      const reserved = this.#reservedFor(id);
      if (reserved) this.#findings.error(id, reserved);
      if (connectorIds.has(id)) {
        this.#findings.error(
          id,
          `reserved for the connector of annotation ${connectorIds.get(id)}`,
        );
      }
    }
  }

  #reservedFor(id) {
    if (id === DIAGRAM_ROOT_ID) return "reserved for the diagram itself";
    if (id.startsWith(ENGINE_ROOT_ID_PREFIX)) {
      return `ids starting with "${ENGINE_ROOT_ID_PREFIX}" are reserved`;
    }
    // The canvas keeps its elements in a plain object, where these names already resolve.
    return Object.hasOwn(Object.prototype, id)
      ? "reserved: it names a built-in property of JavaScript objects"
      : undefined;
  }
}

/** A document in the form the modeler saves: equal data gives equal bytes. */
class CanonicalDocument {
  #input;

  constructor(input) {
    this.#input = input;
  }

  // An empty annotations list is left out, and the text ends with a line break.
  toString() {
    const { annotations, ...others } = this.#collections();
    const known = {
      version: DOCUMENT_VERSION,
      title: typeof this.#input.title === "string" ? this.#input.title : UNTITLED,
      ...others,
      ...(annotations.length > 0 ? { annotations } : {}),
    };
    const document = this.#withForeign(known, this.#input, DOCUMENT_KEYS);
    return `${JSON.stringify(document, null, 2)}\n`;
  }

  #collections() {
    return Object.fromEntries(
      Object.entries(COLLECTIONS).map(([key, kind]) => {
        const elements = Array.isArray(this.#input[key]) ? this.#input[key] : [];
        return [
          key,
          elements.map((element) => this.#element(element, kind)).sort(DiagramElement.compareIds),
        ];
      }),
    );
  }

  #element(element, kind) {
    const known = {};
    for (const field of REQUIRED_KEYS[kind]) known[field] = element[field];
    known.position = this.#rounded(element.position, ["x", "y"]);
    known.size = this.#rounded(element.size, ["width", "height"]);
    for (const field of OPTIONAL_KEYS[kind]) {
      if (element[field]) known[field] = element[field];
    }
    return this.#withForeign(known, element, ELEMENT_KEYS[kind]);
  }

  #rounded(source, fields) {
    return Object.fromEntries(
      fields.map((field) => [field, Math.round(source[field] * 100) / 100]),
    );
  }

  // Unknown fields follow the known ones, sorted; built from entries so "__proto__" stays a field.
  #withForeign(known, source, knownKeys) {
    const foreign = Object.keys(source)
      .filter((key) => !knownKeys.includes(key) && source[key] !== undefined)
      .sort()
      .map((key) => [key, this.#sorted(source[key])]);
    return Object.fromEntries([...Object.entries(known), ...foreign]);
  }

  // JSON objects have no key order, so nested keys are sorted too.
  #sorted(value) {
    if (Array.isArray(value)) return value.map((entry) => this.#sorted(entry));
    if (value === null || typeof value !== "object") return value;
    return Object.fromEntries(
      Object.keys(value)
        .filter((key) => value[key] !== undefined)
        .sort()
        .map((key) => [key, this.#sorted(value[key])]),
    );
  }
}

/** A file on disk and what the command prints about it. */
class FileCheck {
  #path;

  constructor(path) {
    this.#path = path;
  }

  run({ write }) {
    let text;
    let input;
    try {
      text = readFileSync(this.#path, "utf8");
      input = JSON.parse(text);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      return { lines: [this.#path, `  error    ${message}`], errorCount: 1, warningCount: 0 };
    }
    const { errors, warnings, readings } = checkDocument(input);
    const findings = [
      ...errors.map(({ path, message }) => `  error    ${path}: ${message}`),
      ...warnings.map(({ path, message }) => `  warning  ${path}: ${message}`),
    ];
    const lines = [...this.#summary(input), ...this.#block(readings.map((line) => `  ${line}`))];
    lines.push(...this.#block(findings));
    if (errors.length === 0) lines.push(...this.#canonicalForm(text, input, write));
    if (findings.length === 0) lines.push("", "  OK: no errors, no warnings");
    return { lines, errorCount: errors.length, warningCount: warnings.length };
  }

  #summary(input) {
    const counts = Object.entries(COLLECTIONS).map(([key, kind]) => {
      const count = Array.isArray(input[key]) ? input[key].length : 0;
      return `${count} ${kind}${count === 1 ? "" : "s"}`;
    });
    const title = typeof input.title === "string" ? input.title : UNTITLED;
    return [`${this.#path}: "${title}"`, `  ${counts.join(", ")}`];
  }

  #block(lines) {
    return lines.length > 0 ? ["", ...lines] : [];
  }

  #canonicalForm(text, input, write) {
    const canonicalText = formatDocument(input);
    if (text === canonicalText) return [];
    if (write) {
      writeFileSync(this.#path, canonicalText);
      return ["", "  rewritten in canonical form"];
    }
    return [
      "",
      "  note     not in canonical form (key order, id sorting, rounding, final line break); --write normalises it",
    ];
  }
}

/** The command line: `check.mjs <file>... [--write] [--strict]`. */
class CheckCommand {
  #paths;
  #write;
  #strict;

  constructor(argumentList) {
    this.#paths = argumentList.filter((argument) => !argument.startsWith("--"));
    this.#write = argumentList.includes("--write");
    this.#strict = argumentList.includes("--strict");
  }

  /** The exit code. */
  run() {
    if (this.#paths.length === 0) {
      console.error("usage: node check.mjs <file.tt|file.ttm.json>... [--write] [--strict]");
      return 2;
    }
    let failed = false;
    for (const path of this.#paths) {
      const { lines, errorCount, warningCount } = new FileCheck(path).run({ write: this.#write });
      console.log(`${lines.join("\n")}\n`);
      if (errorCount > 0 || (this.#strict && warningCount > 0)) failed = true;
    }
    return failed ? 1 : 0;
  }
}

export function checkDocument(input) {
  return new DocumentCheck(input).result();
}

/** The ends of each interaction of a valid document, for the test that holds them to the modeler's. */
export function interactionEnds({ nodes, interactions }) {
  const teams = nodes.map((team) => new DiagramElement(team, "team"));
  return interactions.map((interaction) => ({
    id: interaction.id,
    ...new InteractionPlace(new DiagramElement(interaction, "interaction"), teams).ends,
  }));
}

export function formatDocument(document) {
  return new CanonicalDocument(document).toString();
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = new CheckCommand(process.argv.slice(2)).run();
}

import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { LazyCanvasContext } from "@miragon/modeler-diagram-js";
import type { WardleyShape } from "../model/index.js";
import { FONT, NOTE_LINE_HEIGHT } from "../draw/index.js";
import { ShapeLabels, type LineGrowth } from "../draw/index.js";
import { FIELD_TO_CAPTION_GAP } from "./fieldError.js";

/** Contract with the renderer: the element's primary name <text> carries this class. */
const NAME_LABEL_CLASS = "wardley-name-label";

const FIELD_PADDING_X = 6;
const FIELD_PADDING_Y = 2;
const FIELD_BORDER = 1.5;
const FIELD_LINE_HEIGHT = 1.25;
const MIN_FONT_SIZE = 11;
const BETWEEN_CAPTIONS_GAP = 4;
const CARET_ROOM = 2;

/** Screen geometry of the label being replaced, relative to the canvas container. */
interface LabelGeometry {
  left: number;
  top: number;
  width: number;
  height: number;
  centered: boolean;
  /** Lines the label is drawn with. */
  lineCount: number;
  fontSize: number;
  fontWeight: string;
  fontStyle: string;
  fontFamily: string;
}

/** How the field of a label lies over the drawn label. */
interface FieldLayout {
  readonly geometry: LabelGeometry;
  readonly lineHeight: number;
  readonly isNote: boolean;
  readonly growth: LineGrowth;
}

/** What a name field reads of the canvas. */
export interface NameFieldParts {
  readonly element: WardleyShape;
  readonly canvas: Canvas;
  readonly elementRegistry: ElementRegistry;
  readonly measureContext: LazyCanvasContext;
}

/** The text field over a name label while it is edited, laid out over the label it hides. */
export class NameField {
  readonly field: HTMLTextAreaElement;
  readonly #element: WardleyShape;
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #measureContext: LazyCanvasContext;
  readonly #isNote: boolean;
  readonly #classedByFallback: SVGTextElement[];
  #geometry: LabelGeometry;
  #growth: LineGrowth;
  #lineHeight: number;

  constructor({ element, canvas, elementRegistry, measureContext }: NameFieldParts, value: string) {
    this.#element = element;
    this.#canvas = canvas;
    this.#elementRegistry = elementRegistry;
    this.#measureContext = measureContext;
    this.#isNote = element.wardleyType === "note";
    const labels = this.#nameLabelElements();
    this.#classedByFallback = [...labels.classedByFallback];
    this.#geometry = this.#labelGeometry(labels.labelElements);
    this.#growth = this.#growthOf();
    this.#lineHeight = this.#lineHeightOf(this.#geometry.fontSize);
    this.field = NameField.#createNameField(this.#isNote, value, this.#geometry, this.#lineHeight);
  }

  /** Places the field over its label and the captions below it. */
  layout(captions: readonly (HTMLElement | undefined)[]): void {
    const field = this.field;
    const { left, top, width, height } = NameField.#fieldBox(
      this.#measureContext.get(),
      field.value,
      {
        geometry: this.#geometry,
        lineHeight: this.#lineHeight,
        isNote: this.#isNote,
        growth: this.#growth,
      },
    );
    Object.assign(field.style, {
      left: `${left}px`,
      top: `${top}px`,
      width: `${width}px`,
      height: `${height}px`,
    });
    // A new line made the field scroll to the caret before it grew to hold it.
    field.scrollTop = 0;
    let captionTop = top + height + FIELD_TO_CAPTION_GAP;
    for (const caption of captions) {
      if (!caption) continue;
      caption.style.left = `${left}px`;
      caption.style.top = `${captionTop}px`;
      captionTop += caption.offsetHeight + BETWEEN_CAPTIONS_GAP;
    }
  }

  /** Measures the label again, after the view changed or the element was redrawn. */
  remeasure(): void {
    // A redraw replaces the label nodes, and a detached node measures as an empty box at 0,0.
    const current = this.#nameLabelElements();
    this.#classedByFallback.push(...current.classedByFallback);
    this.#geometry = this.#labelGeometry(current.labelElements);
    this.#growth = this.#growthOf();
    this.#lineHeight = this.#lineHeightOf(this.#geometry.fontSize);
    Object.assign(this.field.style, {
      fontSize: `${this.#geometry.fontSize}px`,
      lineHeight: `${this.#lineHeight}px`,
    });
  }

  /** Takes the class off the labels only the editor gave it. */
  restoreLabels(): void {
    for (const text of this.#classedByFallback) {
      text.classList.remove(NAME_LABEL_CLASS);
      if (!text.classList.length) text.removeAttribute("class");
    }
  }

  #growthOf(): LineGrowth {
    return this.#isNote
      ? "centered"
      : new ShapeLabels(this.#element).nameLineGrowth(this.#elementRegistry);
  }

  #lineHeightOf(fontSize: number): number {
    return Math.max(
      fontSize * FIELD_LINE_HEIGHT,
      this.#isNote ? NOTE_LINE_HEIGHT * this.#canvas.zoom() : 0,
    );
  }

  /**
   * The <text> nodes showing the element's name. Falls back to matching by content when the
   * renderer does not mark them; the LAST match skips a component's movement target label, which
   * is drawn first and may repeat the name. Fallback matches carry the class only while editing so
   * the CSS hides them.
   */
  #nameLabelElements(): {
    labelElements: SVGTextElement[];
    classedByFallback: SVGTextElement[];
  } {
    const element = this.#element;
    const gfx = this.#canvas.getGraphics(element);
    if (!gfx) return { labelElements: [], classedByFallback: [] };
    const marked = [...gfx.querySelectorAll<SVGTextElement>(`.${NAME_LABEL_CLASS}`)];
    if (marked.length) return { labelElements: marked, classedByFallback: [] };
    const texts = [...gfx.querySelectorAll<SVGTextElement>("text")].filter(
      (text) => !text.closest(".wardley-movement"),
    );
    // The lines of a name are tspans of one text, whose content joins them without a break.
    const drawnLabel = (element.wardleyLabel ?? "").split("\n").join("");
    const matched =
      element.wardleyType === "note"
        ? texts
        : texts.filter((text) => text.textContent === drawnLabel).slice(-1);
    for (const text of matched) text.classList.add(NAME_LABEL_CLASS);
    return { labelElements: matched, classedByFallback: matched };
  }

  #labelGeometry(labelElements: SVGTextElement[]): LabelGeometry {
    const element = this.#element;
    const scale = this.#canvas.zoom();
    const viewbox = this.#canvas.viewbox();
    const containerRect = this.#canvas.getContainer().getBoundingClientRect();
    const reference = labelElements[0];
    // tiny-svg writes presentation attributes such as font-size or text-anchor as inline styles,
    // so only the computed style knows them.
    const referenceStyle = reference ? getComputedStyle(reference) : undefined;
    const fontSize = Math.max(
      MIN_FONT_SIZE,
      (Number.parseFloat(referenceStyle?.fontSize ?? "") || FONT.label) * scale,
    );
    const typography = {
      fontSize,
      fontWeight: referenceStyle?.fontWeight || "normal",
      fontStyle: referenceStyle?.fontStyle || "normal",
      fontFamily: referenceStyle?.fontFamily || FONT.family,
    };

    if (element.wardleyType === "note") {
      return {
        left: (element.x - viewbox.x) * scale,
        top: (element.y - viewbox.y) * scale,
        width: element.width * scale,
        height: element.height * scale,
        centered: true,
        lineCount: Math.max(1, labelElements.length),
        ...typography,
      };
    }
    if (reference) {
      const boxes = labelElements.map((text) => text.getBoundingClientRect());
      const left = Math.min(...boxes.map((box) => box.left));
      const top = Math.min(...boxes.map((box) => box.top));
      return {
        left: left - containerRect.left,
        top: top - containerRect.top,
        width: Math.max(...boxes.map((box) => box.right)) - left,
        height: Math.max(...boxes.map((box) => box.bottom)) - top,
        centered: referenceStyle?.textAnchor === "middle",
        lineCount: Math.max(1, reference.querySelectorAll("tspan").length),
        ...typography,
      };
    }
    // No visible label (e.g. a pipeline whose name is shown by its same-named component).
    return {
      left: (element.x + element.width + 6 - viewbox.x) * scale,
      top: (element.y + element.height / 2 - viewbox.y) * scale - fontSize / 2,
      width: 0,
      height: fontSize,
      centered: false,
      lineCount: 1,
      ...typography,
    };
  }

  static #measureTextWidth(
    measureContext: CanvasRenderingContext2D | null,
    text: string,
    font: string,
    fontSizePx: number,
  ): number {
    if (!measureContext) return text.length * fontSizePx * 0.6;
    measureContext.font = font;
    return measureContext.measureText(text).width;
  }

  static #createNameField(
    isNote: boolean,
    value: string,
    geometry: LabelGeometry,
    lineHeight: number,
  ): HTMLTextAreaElement {
    const field = document.createElement("textarea");
    field.className = "wardley-label-input wardley-label-input--name wardley-label-textarea";
    field.value = value;
    field.rows = 1;
    field.setAttribute("aria-label", isNote ? "Note text" : "Name");
    field.spellcheck = false;
    field.wrap = "off";
    Object.assign(field.style, {
      position: "absolute",
      fontFamily: geometry.fontFamily,
      fontSize: `${geometry.fontSize}px`,
      fontWeight: geometry.fontWeight,
      fontStyle: geometry.fontStyle,
      lineHeight: `${lineHeight}px`,
      padding: `${FIELD_PADDING_Y}px ${FIELD_PADDING_X}px`,
      textAlign: geometry.centered ? "center" : "left",
    });
    return field;
  }

  /**
   * Field box over the label: as wide as its content (never narrower than a note's own box), centred
   * on centred labels, otherwise starting where the label text starts. New lines spread as the saved
   * label's will: around the label's middle, upward with the field's last line kept on the label's
   * last, or downward with its first line kept on the label's first.
   */
  static #fieldBox(
    measureContext: CanvasRenderingContext2D | null,
    value: string,
    { geometry, lineHeight, isNote, growth }: FieldLayout,
  ): { left: number; top: number; width: number; height: number } {
    const font = `${geometry.fontStyle} ${geometry.fontWeight} ${geometry.fontSize}px ${geometry.fontFamily}`;
    const chrome = 2 * (FIELD_PADDING_X + FIELD_BORDER) + CARET_ROOM;
    const lines = (value || " ").split("\n");
    const textWidth = Math.max(
      ...lines.map((line) =>
        NameField.#measureTextWidth(measureContext, line, font, geometry.fontSize),
      ),
    );
    const width = Math.max(
      textWidth + chrome,
      geometry.fontSize * 2 + chrome,
      isNote ? geometry.width : 0,
    );
    const chromeHeight = 2 * (FIELD_PADDING_Y + FIELD_BORDER);
    const height = Math.max(lines.length * lineHeight + chromeHeight, isNote ? geometry.height : 0);
    const left = geometry.centered
      ? geometry.left + geometry.width / 2 - width / 2
      : geometry.left - FIELD_PADDING_X - FIELD_BORDER;
    const labelMiddle = geometry.top + geometry.height / 2;
    const drawnLinesHeight = geometry.lineCount * lineHeight + chromeHeight;
    const top =
      growth === "up"
        ? labelMiddle + drawnLinesHeight / 2 - height
        : growth === "down"
          ? labelMiddle - drawnLinesHeight / 2
          : labelMiddle - height / 2;
    return { left, top, width, height };
  }
}

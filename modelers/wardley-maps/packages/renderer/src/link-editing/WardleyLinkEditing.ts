import type Canvas from "diagram-js/lib/core/Canvas";
import type { Injector } from "didi";
import { WardleyReadOnly } from "../read-only/index.js";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { ComponentElement, SubmapElement } from "@miragon/wardley-schema-model";
import type { WardleyShape } from "../model/index.js";
import type { WardleyModeling } from "../modeling/index.js";
import {
  FieldErrorCaption,
  WardleyLabelEditing,
  FIELD_TO_CAPTION_GAP,
  isImeCompositionKey,
  type FieldSelection,
} from "../label-editing/index.js";
import { LinkUrl } from "./link-url.js";
import { isKeyOnHiddenTarget } from "../a11y/index.js";

interface ActiveLinkEdit {
  elementId: string;
  field: HTMLInputElement;
  commit: () => void;
  cleanup: () => void;
  /** Places the field below its element again after the view changed. */
  relayout: () => void;
}

/** Screen px from the element's top edge: two 28px pad rows plus their gap and a margin. */
const CONTEXT_PAD_CLEARANCE = 72;

/** Below diagram-js's own `shape.changed` listener, which redraws the element. */
const AFTER_REDRAW_PRIORITY = 500;

const INVALID_HINT = "Use an http(s) or mailto address, or a relative path such as ./other.wmap";

/** Element types that carry an OWM `url(...)` reference. */
export function canHaveLink(shape: WardleyShape): boolean {
  return shape.wardleyType === "component" || shape.wardleyType === "submap";
}

/** The stored address: `url` on components, `urlRef` on submaps (both live on the businessObject). */
export function linkOf(shape: WardleyShape): string | undefined {
  const businessObject = shape.businessObject;
  if (shape.wardleyType === "submap") return (businessObject as SubmapElement | undefined)?.urlRef;
  if (shape.wardleyType === "component")
    return (businessObject as ComponentElement | undefined)?.url;
  return undefined;
}

/**
 * Inline editor for the link of a component or submap (OWM `url Name [address]` + `url(Name)`).
 * Commits exactly one undoable step (`WardleyModeling.setLink`); addresses outside the allowlist (http, https,
 * mailto, relative) are rejected and the field stays open marked invalid.
 */
export default class WardleyLinkEditing {
  static $inject = ["eventBus", "canvas", "wardleyModeling", "injector"];

  private active: ActiveLinkEdit | null = null;
  private relayoutPending = false;

  constructor(
    eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly modeling: WardleyModeling,
    private readonly injector: Injector,
  ) {
    eventBus.on(["element.mousedown", "drag.init"], () => this.active?.commit());
    // A host's view change (restoring the view after a peer's re-import, a refit) must not commit
    // the half-typed address into the shared document (modeler-api L5): the field follows instead.
    eventBus.on("canvas.viewbox.changing", () => this.relayoutAfterViewChange());
    eventBus.on("canvas.viewbox.changed", () => this.active?.relayout());
    // A redraw of the edited element (a host resizing the map while the field is open) moves it
    // without a view change; the priority waits for the redraw.
    eventBus.on("shape.changed", AFTER_REDRAW_PRIORITY, (event: { element?: { id?: string } }) => {
      if (this.active && event.element?.id === this.active.elementId) this.active.relayout();
    });
    eventBus.on(["diagram.clear", "diagram.destroy"], () => this.cancel());
  }

  /** Sets (or with an empty value removes) the link. Returns false when the address is not allowed. */
  setLink(shape: WardleyShape, rawUrl: string | undefined): boolean {
    if (!canHaveLink(shape)) return false;
    const link = new LinkUrl(rawUrl ?? "");
    const url = link.address;
    if (url && !link.isAllowed) return false;
    if ((linkOf(shape) ?? "") === url) return true;
    this.modeling.setLink(shape, url || undefined);
    return true;
  }

  /**
   * @param options.value field content to restore instead of the current link (re-import).
   * @param options.selection caret or selection to restore; without it the whole text is selected.
   */
  activate(
    shape: WardleyShape,
    options: { value?: string; selection?: FieldSelection } = {},
  ): void {
    if (!canHaveLink(shape) || WardleyReadOnly.isReadOnlyIn(this.injector)) return;
    this.active?.commit();

    const container = this.canvas.getContainer();
    const field = document.createElement("input");
    // type="url" would flag relative paths such as ./other.wmap as :invalid.
    field.type = "text";
    field.inputMode = "url";
    field.spellcheck = false;
    field.autocomplete = "off";
    field.className = "wardley-label-input wardley-link-input";
    field.placeholder = "https://… or ./other.wmap";
    field.setAttribute("aria-label", `Link of ${shape.wardleyLabel || shape.wardleyType}`);
    field.value = options.value ?? linkOf(shape) ?? "";
    field.style.position = "absolute";
    const placeField = () => {
      const scale = this.canvas.zoom();
      const viewbox = this.canvas.viewbox();
      // Below the element and its two-row context pad, which sit to the right of the element's top.
      field.style.left = `${(shape.x - viewbox.x) * scale}px`;
      field.style.top = `${(shape.y - viewbox.y) * scale + CONTEXT_PAD_CLEARANCE}px`;
    };
    placeField();
    container.appendChild(field);
    WardleyLabelEditing.focusField(field, options);

    let done = false;
    const cleanup = () => {
      if (done) return;
      done = true;
      field.removeEventListener("keydown", onKey);
      field.removeEventListener("blur", onBlur);
      field.removeEventListener("input", clearInvalid);
      error.clear();
      field.remove();
      this.active = null;
    };
    const placeCaption = (caption: HTMLElement) => {
      caption.style.left = field.style.left;
      caption.style.top = `${field.offsetTop + field.offsetHeight + FIELD_TO_CAPTION_GAP}px`;
    };
    const error = new FieldErrorCaption(
      container,
      field,
      `wardley-link-error-${shape.id}`,
      placeCaption,
    );
    const markInvalid = () => error.show(INVALID_HINT);
    const clearInvalid = () => error.clear();
    const tryCommit = (): boolean => {
      if (done) return true;
      const link = new LinkUrl(field.value);
      const url = link.address;
      if (url && !link.isAllowed) {
        markInvalid();
        return false;
      }
      cleanup();
      this.setLink(shape, url);
      return true;
    };
    // Leaving the field with a rejected address discards it rather than trapping the user.
    const commit = () => {
      if (!tryCommit()) cleanup();
    };
    const onKey = (event: KeyboardEvent) => {
      if (isImeCompositionKey(event) || isKeyOnHiddenTarget(event)) return;
      if (event.key === "Escape") {
        event.preventDefault();
        cleanup();
        this.canvas.focus();
      } else if (event.key === "Enter") {
        event.preventDefault();
        if (tryCommit()) this.canvas.focus();
      }
    };
    const onBlur = () => commit();
    field.addEventListener("keydown", onKey);
    field.addEventListener("blur", onBlur);
    field.addEventListener("input", clearInvalid);

    const relayout = () => {
      if (done) return;
      placeField();
      if (error.caption) placeCaption(error.caption);
    };
    this.active = { elementId: shape.id, field, commit, cleanup, relayout };
  }

  cancel(): void {
    this.active?.cleanup();
  }

  /** `canvas.viewbox.changing` fires before the change, and `changed` waits 300ms under `deferUpdate`. */
  private relayoutAfterViewChange(): void {
    if (!this.active || this.relayoutPending) return;
    this.relayoutPending = true;
    queueMicrotask(() => {
      this.relayoutPending = false;
      this.active?.relayout();
    });
  }

  /** Saves the open link edit (if any) as if focus had left the field; a rejected address is dropped. */
  commitActiveEdit(): void {
    this.active?.commit();
  }

  getActiveEdit(): { elementId: string; value: string; selection: FieldSelection } | null {
    if (!this.active) return null;
    const { elementId, field } = this.active;
    return {
      elementId,
      value: field.value,
      selection: { start: field.selectionStart ?? 0, end: field.selectionEnd ?? 0 },
    };
  }
}

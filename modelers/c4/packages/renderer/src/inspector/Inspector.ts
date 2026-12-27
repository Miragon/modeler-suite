import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import { isImeCompositionKey } from "@miragon/modeler-diagram-js";
import { PadIcon } from "../draw/index.js";
import { editAtField } from "../label-editing/index.js";
import { ModelerAccess, DOCUMENT_EVENTS } from "../navigation/index.js";
import { Forms } from "../navigation/index.js";
import type { C4DialogModeler } from "../navigation/index.js";
import { isBoundaryShape, isElementShape, isRelationshipConnection } from "../model/index.js";
import { TagsField, type FieldControl, type FieldSpec } from "./fields.js";
import { InspectorContent, type Target } from "./InspectorContent.js";
import "./inspector.css";
import { SelectionVisibility, type SelectionKeeper } from "./keepSelectionVisible.js";

/** The shell's `InspectorHandle` satisfies it. */
export interface InspectorSlot {
  readonly element: HTMLElement;
  isOpen(): boolean;
  open(): void;
  close(): void;
}

export interface InspectorHandle {
  /** Shows the values but disables every control that changes them, while the host can't save. */
  setReadOnly(readOnly: boolean): void;
  /** Commits a field still being typed in (the VS Code save flush); true when one was. */
  commitDraft(): boolean;
  destroy(): void;
}

export interface InspectorOptions {
  /** VS Code: "Defined on line N" reveals the text. Without it, the line is not offered. */
  onRevealSource?(line: number): void;
}

interface Shown {
  readonly token: string;
  readonly signature: string;
  readonly title: HTMLElement;
  /** What stands above the fields (a relationship's ends, a boundary's note). */
  readonly before: HTMLElement;
  readonly controls: FieldControl[];
  readonly dynamic: HTMLElement;
}

/** One token per selected shape object, which an identifier rename keeps (SPEC 1.5). */
class ShapeTokens {
  readonly #tokens = new WeakMap<object, number>();
  #count = 0;

  of(element: object): string {
    let token = this.#tokens.get(element);
    if (token === undefined) {
      this.#count += 1;
      token = this.#count;
      this.#tokens.set(element, token);
    }
    return String(token);
  }
}

/**
 * The inspector's content in the host's panel (SPEC 5.6, guide §5.11), plain DOM: it opens the
 * panel on a selection with something to edit and closes it otherwise. Every field commits on
 * blur or Enter as one command; Escape reverts a draft, an Escape no field used closes the panel
 * and hands the focus to the canvas. A refused value shows at its field.
 */
class Inspector implements InspectorHandle {
  private readonly eventBus: EventBus;
  private readonly keeper: SelectionKeeper;
  private shown: Shown | undefined;
  private readOnly = false;
  readonly #content: InspectorContent;
  private readonly shapeTokens = new ShapeTokens();
  private destroyed = false;
  private readonly render = () => this.update();

  constructor(
    private readonly slot: InspectorSlot,
    private readonly modeler: C4DialogModeler,
    options: InspectorOptions,
  ) {
    this.#content = new InspectorContent(
      {
        modeler,
        panel: slot.element,
        onRevealSource: options.onRevealSource,
        isReadOnly: () => this.readOnly,
      },
      (control) => this.commit(control),
    );
    this.eventBus = modeler.diagram.get<EventBus>("eventBus");
    this.keeper = new SelectionVisibility(
      this.canvas(),
      slot.element,
      () => !!new ModelerAccess(modeler).service<Dragging>("dragging")?.context(),
    );
    this.eventBus.on(["selection.changed", ...DOCUMENT_EVENTS], this.render);
    this.eventBus.on("diagram.destroy", () => this.destroy());
    slot.element.addEventListener("keydown", this.onPanelKey);
    this.update();
  }

  setReadOnly(readOnly: boolean): void {
    if (this.destroyed || readOnly === this.readOnly) return;
    this.readOnly = readOnly;
    this.update();
  }

  commitDraft(): boolean {
    if (this.destroyed || !this.shown) return false;
    const active = this.slot.element.ownerDocument.activeElement;
    const control = this.shown.controls.find((candidate) => candidate.field.control === active);
    if (
      !control ||
      Inspector.normalized(control.spec, control.field.control.value) === control.committed
    ) {
      return false;
    }
    this.commit(control);
    return true;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.eventBus.off(["selection.changed", ...DOCUMENT_EVENTS], this.render);
    this.slot.element.removeEventListener("keydown", this.onPanelKey);
    this.keeper.destroy();
    this.slot.element.replaceChildren();
    this.shown = undefined;
  }

  private readonly onPanelKey = (event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || isImeCompositionKey(event)) return;
    event.preventDefault();
    this.closeAndFocusCanvas();
  };

  private closeAndFocusCanvas(): void {
    new ModelerAccess(this.modeler).service<Selection>("selection")?.select(null);
    this.canvas().focus();
  }

  private canvas(): Canvas {
    return this.modeler.diagram.get<Canvas>("canvas");
  }

  private target(): Target | undefined {
    const selected = new ModelerAccess(this.modeler).service<Selection>("selection")?.get() ?? [];
    const [only, ...more] = selected;
    if (only && more.length === 0) {
      if (isElementShape(only) || isBoundaryShape(only)) return { kind: "element", shape: only };
      if (isRelationshipConnection(only)) return { kind: "relationship", connection: only };
      return undefined;
    }
    const ids = selected.filter(isElementShape).map((shape) => shape.c4.id);
    const relationships = selected.filter(isRelationshipConnection).map(({ c4 }) => c4.key);
    const count = ids.length + relationships.length;
    return count > 1 ? { kind: "several", ids, relationships, count } : undefined;
  }

  private update(): void {
    if (this.destroyed) return;
    const target = this.target();
    const owner = this.slot.element.ownerDocument;
    const forms = new Forms(owner);
    const hadFocus = this.slot.element.contains(owner.activeElement);
    const content = target && this.#content.build(target);
    if (!target || !content) {
      this.shown = undefined;
      this.keeper.forget();
      this.slot.element.replaceChildren();
      this.slot.close();
      if (hadFocus && owner.hasFocus()) this.canvas().focus();
      return;
    }
    const token = this.tokenOf(target);
    const reuse = this.shown?.token === token && this.shown.signature === content.signature;
    if (reuse && this.shown) {
      this.shown.title.textContent = content.title;
      this.shown.before.replaceChildren(...content.before);
      this.refreshValues(this.shown, content.specs);
      this.replaceDynamic(this.shown, content.dynamic);
      return;
    }
    const focusedField =
      hadFocus && owner.activeElement instanceof HTMLElement
        ? owner.activeElement.dataset.field
        : undefined;
    const isNew = this.shown?.token !== token;
    const root = forms.node("div", "c4-inspector c4-form");
    const title = forms.node("h2", "c4-inspector-title", content.title);
    const fields = forms.node("fieldset", "c4-form c4-inspector-fields");
    fields.disabled = this.readOnly || new ModelerAccess(this.modeler).isLocked();
    const controls = content.specs.map((spec) => this.control(forms, spec));
    const before = forms.node("div", "c4-inspector-before", ...content.before);
    fields.append(
      before,
      ...controls.flatMap(({ field, extras }) => (extras ? [field.root, extras] : [field.root])),
    );
    const dynamic = forms.node("div", "c4-inspector-dynamic");
    dynamic.append(...content.dynamic);
    root.append(this.header(forms, title), fields, dynamic);
    this.slot.element.replaceChildren(root);
    this.shown = { token, signature: content.signature, title, before, controls, dynamic };
    this.slot.open();
    if (focusedField !== undefined) {
      root.querySelector<HTMLElement>(`[data-field="${CSS.escape(focusedField)}"]`)?.focus();
    }
    if (isNew && target.kind !== "several") {
      const selected = new ModelerAccess(this.modeler).service<Selection>("selection")?.get() ?? [];
      this.keeper.keepVisible(selected as Element[]);
    }
  }

  private tokenOf(target: Target): string {
    if (target.kind === "element") return `element:${this.shapeTokens.of(target.shape)}`;
    if (target.kind === "relationship")
      return `relationship:${this.shapeTokens.of(target.connection)}`;
    return `several:${[...target.ids, ...target.relationships].join(" ")}`;
  }

  private refreshValues(shown: Shown, specs: readonly FieldSpec[]): void {
    const owner = this.slot.element.ownerDocument;
    const forms = new Forms(owner);
    shown.controls.forEach((control, index) => {
      const spec = specs[index];
      if (!spec) return;
      const fresh = Inspector.normalized(spec, spec.value);
      const clean =
        Inspector.normalized(control.spec, control.field.control.value) === control.committed;
      if (clean && owner.activeElement !== control.field.control) {
        control.field.control.value = spec.value;
      }
      control.spec = spec;
      control.committed = fresh;
      if (control.extras) this.drawExtras(control, forms);
    });
  }

  /**
   * Draws a field's choices again once what they offer changed, so a commit that changes nothing
   * there keeps the choice under the pointer and the next Tab stop. A focused choice that went
   * (its tag is the element's now) hands the focus to its next sibling, else the one before, else
   * the field.
   */
  private drawExtras(control: FieldControl, forms: Forms): void {
    const { extras } = control;
    const signature = control.spec.extras?.signature ?? "";
    if (!extras || control.extrasSignature === signature) return;
    control.extrasSignature = signature;
    const active = this.slot.element.ownerDocument.activeElement;
    const focused = active instanceof HTMLElement && extras.contains(active) ? active : undefined;
    const siblings = [...(focused?.parentElement?.children ?? [])].filter(
      (sibling): sibling is HTMLElement =>
        sibling instanceof HTMLElement && sibling.dataset.focusKey !== undefined,
    );
    const at = focused ? siblings.indexOf(focused) : -1;
    const candidates = [
      ...(focused ? [focused] : []),
      ...siblings.slice(at + 1),
      ...siblings.slice(0, Math.max(at, 0)).reverse(),
    ];
    extras.replaceChildren(...(control.spec.extras?.draw(control, forms) ?? []));
    extras.hidden = extras.childElementCount === 0;
    if (!focused) return;
    const successor = candidates
      .map(({ dataset }) =>
        extras.querySelector<HTMLElement>(
          `[data-focus-key="${CSS.escape(dataset.focusKey ?? "")}"]`,
        ),
      )
      .find((candidate) => candidate !== null);
    (successor ?? control.field.control).focus();
  }

  /**
   * A commit on blur redraws what it changed, which can be the control Tab was moving to (the
   * views after a rename): the focus goes to the control drawn in its place.
   */
  private focusReplacement(arriving: EventTarget | null): void {
    if (!(arriving instanceof HTMLElement) || arriving.isConnected) return;
    const { focusKey, field } = arriving.dataset;
    const selector =
      focusKey !== undefined
        ? `[data-focus-key="${CSS.escape(focusKey)}"]`
        : field !== undefined
          ? `[data-field="${CSS.escape(field)}"]`
          : undefined;
    if (selector) this.slot.element.querySelector<HTMLElement>(selector)?.focus();
  }

  private replaceDynamic(shown: Shown, parts: readonly HTMLElement[]): void {
    const owner = this.slot.element.ownerDocument;
    const active = owner.activeElement;
    const key =
      active instanceof HTMLElement && shown.dynamic.contains(active)
        ? active.dataset.focusKey
        : undefined;
    shown.dynamic.replaceChildren(...parts);
    if (key !== undefined) {
      shown.dynamic.querySelector<HTMLElement>(`[data-focus-key="${CSS.escape(key)}"]`)?.focus();
    }
  }

  private header(forms: Forms, title: HTMLElement): HTMLElement {
    const close = forms.node("button", "c4-inspector-close");
    close.type = "button";
    close.setAttribute("aria-label", "Close");
    close.setAttribute("aria-keyshortcuts", "Escape");
    close.innerHTML = new PadIcon("x").svg();
    close.addEventListener("click", () => this.closeAndFocusCanvas());
    return forms.node("div", "c4-inspector-head", title, close);
  }

  private control(forms: Forms, spec: FieldSpec): FieldControl {
    const field = forms.textField({
      label: spec.label,
      value: spec.value,
      name: spec.name,
      ...(spec.multiline ? { multiline: true } : {}),
      readOnlyReason: spec.reason,
    });
    const extras = spec.extras ? forms.node("div", "c4-inspector-extras") : undefined;
    const control: FieldControl = {
      spec,
      field,
      committed: Inspector.normalized(spec, spec.value),
      extras,
      extrasSignature: undefined,
    };
    this.drawExtras(control, forms);
    const input = field.control;
    if (spec.describedBy !== undefined) {
      input.readOnly = true;
      input.setAttribute("aria-describedby", spec.describedBy);
    }
    input.addEventListener("input", () => field.clearError());
    input.addEventListener("blur", (blur: Event) => {
      const arriving = (blur as FocusEvent).relatedTarget;
      this.commit(control);
      this.focusReplacement(arriving);
    });
    input.addEventListener("keydown", (keydown: Event) => {
      const event = keydown as KeyboardEvent;
      if (isImeCompositionKey(event)) return;
      if (event.key === "Escape") {
        const invalid = input.getAttribute("aria-invalid") === "true";
        if (Inspector.normalized(control.spec, input.value) === control.committed && !invalid) {
          return;
        }
        event.preventDefault();
        event.stopPropagation();
        input.value = control.spec.value;
        field.clearError();
      } else if (event.key === "Enter" && input instanceof HTMLInputElement) {
        event.preventDefault();
        // The canvas keys act only while the canvas has the focus (TT's afterEnter).
        if (this.commit(control)) this.canvas().focus();
      }
    });
    return control;
  }

  /** True when nothing is left to write. */
  private commit(control: FieldControl): boolean {
    if (this.destroyed || this.readOnly) return false;
    const input = control.field.control;
    if (input.readOnly || input.disabled) return true;
    const value = input.value;
    if (Inspector.normalized(control.spec, value) === control.committed) return true;
    const { outcome, refusal } = editAtField(this.eventBus, () => control.spec.commit(value));
    if (refusal !== undefined || (outcome && !outcome.ok)) {
      control.field.showError(
        refusal ?? "Couldn't write this change into the DSL. Edit the text instead.",
      );
      return false;
    }
    return true;
  }

  private static normalized(spec: FieldSpec, value: string): string {
    return spec.name === "tags" ? new TagsField(TagsField.tagsOf(value)).text() : value.trim();
  }
}

/** Mounts the inspector into a host's panel (the shell's `inspector` slot). */
export function mountInspector(
  slot: InspectorSlot,
  modeler: C4DialogModeler,
  options: InspectorOptions = {},
): InspectorHandle {
  return new Inspector(slot, modeler, options);
}

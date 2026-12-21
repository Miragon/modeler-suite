/**
 * The context pad. Connecting is a pointer gesture, so Tab skips it; "Add annotation" attaches one by
 * keyboard. Connect and delete hand the focus to the canvas; when diagram-js rebuilds the pad, a
 * focused entry moves to the same entry of the new pad, or to the canvas. Under the read-only lock
 * there is no pad.
 */

import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Connect from "diagram-js/lib/features/connect/Connect";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type {
  ContextPadEntries,
  ContextPadEntry,
  default as ContextPadProvider,
} from "diagram-js/lib/features/context-pad/ContextPadProvider";
import type { Element } from "diagram-js/lib/model/Types";
import {
  isTtAnnotation,
  isTtAssociation,
  isTtElement,
  isTtFlow,
  isTtInteraction,
  type TtElement,
} from "../model/index.js";
import type { TtLabelEditing } from "../label-editing/index.js";
import type { TtModeling } from "../modeling/index.js";
import { READ_ONLY_CHANGED_EVENT, type TtReadOnly } from "../read-only/index.js";
import { isKeyOnHiddenTarget } from "@miragon/modeler-diagram-js";
import { CanvasFocus } from "../keyboard/index.js";
import {
  ICON_LINK,
  ICON_MESSAGE_SQUARE_PLUS,
  ICON_PENCIL,
  ICON_TRASH,
  IconMarkup,
  type IconNode,
} from "../draw/index.js";

const ENTRY_SELECTOR = ".djs-context-pad .entry[data-action]";
const PAD_PARENT_SELECTOR = ":scope > .djs-context-pad-parent";

export default class TtContextPadProvider implements ContextPadProvider {
  static $inject = [
    "contextPad",
    "modeling",
    "ttModeling",
    "ttLabelEditing",
    "connect",
    "selection",
    "canvas",
    "eventBus",
    "injector",
  ];

  private readonly readOnly: TtReadOnly | null;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly contextPad: ContextPad,
    private readonly modeling: Modeling,
    private readonly ttModeling: TtModeling,
    private readonly labelEditing: TtLabelEditing,
    private readonly connect: Connect,
    private readonly selection: Selection,
    private readonly canvas: Canvas,
    eventBus: EventBus,
    injector: { get<T>(name: string, strict?: boolean): T | null },
  ) {
    this.readOnly = injector.get<TtReadOnly>("ttReadOnly", false);
    contextPad.registerProvider(this);
    eventBus.on("contextPad.open.allowed", () => (this.readOnly?.isReadOnly() ? false : undefined));
    eventBus.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
      if (event.readOnly) contextPad.close();
    });
    const container = canvas.getContainer();
    container.addEventListener("keydown", (keyboardEvent) => this.onEntryKeyDown(keyboardEvent));
    const padParent = container.querySelector<HTMLElement>(PAD_PARENT_SELECTOR);
    if (padParent) {
      const stopWatching = new CanvasFocus(canvas).watchDropped(padParent, (lost) =>
        this.focusSameEntryOrCanvas(lost.closest(ENTRY_SELECTOR)?.getAttribute("data-action")),
      );
      eventBus.on("diagram.destroy", stopWatching);
    }
  }

  getContextPadEntries(element: Element): ContextPadEntries {
    if (this.readOnly?.isReadOnly()) return {};
    if (isTtAssociation(element))
      return { delete: this.deleteEntry([element], "Delete connector") };
    if (!isTtElement(element)) return {};

    if (isTtAnnotation(element)) {
      const startConnect = (event: Event) => {
        this.connect.start(event as MouseEvent, element);
        new CanvasFocus(this.canvas).handBack(event);
      };
      return {
        "edit-label": this.editEntry(element),
        connect: {
          group: "edit",
          title: "Attach to element",
          html: TtContextPadProvider.cpHtml(ICON_LINK, "Attach to element", false),
          action: { click: startConnect },
        },
        delete: this.deleteEntry([element], "Delete"),
      };
    }

    const appendAnnotation = () => {
      const annotation = this.ttModeling.appendAnnotation(element);
      this.selection.select(annotation as unknown as Element);
      this.labelEditing.activate(annotation);
    };
    return {
      "edit-label": this.editEntry(element),
      "append-annotation": {
        group: "edit",
        title: "Add annotation",
        html: TtContextPadProvider.cpHtml(ICON_MESSAGE_SQUARE_PLUS, "Add annotation"),
        action: { click: appendAnnotation, keyboard: appendAnnotation },
      },
      delete: this.deleteEntry([element], "Delete"),
    };
  }

  getMultiElementContextPadEntries(elements: Element[]): ContextPadEntries {
    if (this.readOnly?.isReadOnly()) return {};
    return { delete: this.deleteEntry(elements, `Delete ${elements.length} elements`) };
  }

  private onEntryKeyDown(event: KeyboardEvent): void {
    if ((event.key !== "Enter" && event.key !== " ") || event.repeat || isKeyOnHiddenTarget(event))
      return;
    const entry = (event.target as HTMLElement | null)?.closest?.(ENTRY_SELECTOR);
    const action = entry?.getAttribute("data-action");
    if (!action) return;
    event.preventDefault();
    event.stopPropagation();
    this.contextPad.triggerEntry(action, "keyboard", event);
  }

  private focusSameEntryOrCanvas(action: string | null | undefined): void {
    const container = this.canvas.getContainer();
    const entry = action
      ? container.querySelector<HTMLElement>(
          `.djs-context-pad.open .entry[data-action="${CSS.escape(action)}"]`,
        )
      : null;
    entry?.focus({ preventScroll: true });
    if (container.ownerDocument.activeElement !== entry) this.canvas.focus();
  }

  private editEntry(element: TtElement): ContextPadEntry {
    const title = TtContextPadProvider.editTitle(element);
    const activate = () => this.labelEditing.activate(element);
    return {
      group: "edit",
      title,
      html: TtContextPadProvider.cpHtml(ICON_PENCIL, title),
      action: { click: activate, keyboard: activate },
    };
  }

  private deleteEntry(elements: Element[], title: string): ContextPadEntry {
    const remove = () => {
      this.modeling.removeElements([...elements]);
      this.canvas.focus();
    };
    return {
      group: "edit",
      title,
      html: TtContextPadProvider.cpHtml(ICON_TRASH, title),
      action: { click: remove, keyboard: remove },
    };
  }

  private static cpHtml(icon: IconNode, title: string, focusable = true): string {
    return `<div class="entry tt-cp-entry" role="button" tabindex="${focusable ? 0 : -1}" aria-label="${title}">${new IconMarkup(icon).svg()}</div>`;
  }

  private static editTitle(element: TtElement): string {
    if (isTtAnnotation(element)) return "Edit text";
    if (isTtInteraction(element) || isTtFlow(element)) return "Edit label";
    return "Rename";
  }
}

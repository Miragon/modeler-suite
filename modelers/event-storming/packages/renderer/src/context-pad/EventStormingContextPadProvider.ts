import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Connect from "diagram-js/lib/features/connect/Connect";
import type Create from "diagram-js/lib/features/create/Create";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import type {
  ContextPadEntries,
  default as ContextPadProvider,
} from "diagram-js/lib/features/context-pad/ContextPadProvider";
import type { Element } from "diagram-js/lib/model/Types";
import {
  isEventStormingShape,
  isEventStormingConnection,
  isStickyKind,
  type EventStormingConnection,
  type EventStormingShape,
} from "../model/index.js";
import type { EventStormingModeling } from "../modeling/index.js";
import type { EventStormingLabelEditing } from "../label-editing/index.js";
import type { EventStormingElementFactory } from "../elements/index.js";
import type { EventStormingColorPicker } from "../color-picker/index.js";
import type { EventStormingSpellingVariants } from "../vocabulary/index.js";
import { POPUP_PROVIDER_ID } from "../popup/index.js";
import { READ_ONLY_CHANGED_EVENT, type EventStormingReadOnly } from "../read-only/index.js";
import { type LucideIconName, ChromeIcon } from "../draw/index.js";
import { focusCanvasWithoutRing } from "@miragon/modeler-diagram-js";

/** Title of the single append entry — the kind is chosen in the popup, not in the pad. */
const APPEND_TITLE = "Append sticky (auto-connect, choose the type after placing)";

/** Context actions per element. */
export default class EventStormingContextPadProvider implements ContextPadProvider {
  static $inject = [
    "contextPad",
    "modeling",
    "connect",
    "create",
    "popupMenu",
    "eventStormingModeling",
    "eventStormingLabelEditing",
    "eventStormingElementFactory",
    "eventStormingColorPicker",
    "eventBus",
    "eventStormingReadOnly",
    "canvas",
    "eventStormingSpellingVariants",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    contextPad: ContextPad,
    private readonly modeling: Modeling,
    private readonly connect: Connect,
    private readonly create: Create,
    private readonly popupMenu: PopupMenu,
    private readonly eventStormingModeling: EventStormingModeling,
    private readonly labelEditing: EventStormingLabelEditing,
    private readonly factory: EventStormingElementFactory,
    private readonly colorPicker: EventStormingColorPicker,
    eventBus?: EventBus,
    private readonly readOnly?: Pick<EventStormingReadOnly, "isReadOnly">,
    private readonly canvas?: Pick<Canvas, "focus" | "getContainer">,
    private readonly spellingVariants?: Pick<EventStormingSpellingVariants, "variantOf" | "unify">,
  ) {
    contextPad.registerProvider(this);
    eventBus?.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
      if (event.readOnly) contextPad.close();
    });
  }

  getContextPadEntries(element: Element): ContextPadEntries {
    if (this.readOnly?.isReadOnly()) return {};
    if (isEventStormingConnection(element)) return this.connectionEntries(element);
    if (!isEventStormingShape(element)) return {};
    const shape = element as EventStormingShape;
    const kind = shape.eventStormingType;
    const entries: ContextPadEntries = {
      ...(isStickyKind(kind) ? this.stickyEntries(shape) : {}),
      ...(kind === "drawing" ? this.drawingEntries(shape) : {}),
    };

    // Drawings have no label (pure geometry).
    if (kind !== "drawing") {
      entries["edit-label"] = {
        group: "edit",
        title: "Edit label",
        html: EventStormingContextPadProvider.cpHtml("pencil", "Edit label"),
        action: { click: () => this.labelEditing.activate(shape) },
      };
    }

    const spellingVariants = this.spellingVariants;
    if (spellingVariants?.variantOf(shape)) {
      const spelling = shape.eventStormingLabel.replace(/\r?\n/g, " ");
      const title = `Unify spelling to “${spelling}”`;
      entries["unify-spelling"] = {
        group: "edit",
        title,
        html: EventStormingContextPadProvider.cpHtml("spell-check", title),
        action: { click: this.focusingCanvas(() => spellingVariants.unify(shape)) },
      };
    }

    // Its own group, appended last: the destructive entry closes the island (guide §8).
    entries["delete"] = {
      group: "delete",
      title: "Delete",
      html: EventStormingContextPadProvider.cpHtml("trash", "Delete"),
      action: {
        click: this.focusingCanvas(() =>
          this.modeling.removeElements([shape as unknown as Element]),
        ),
      },
    };

    return entries;
  }

  /** An arrow's entries: edit its annotation, delete it. */
  private connectionEntries(conn: EventStormingConnection): ContextPadEntries {
    return {
      "edit-label": {
        group: "edit",
        title: "Edit arrow label",
        html: EventStormingContextPadProvider.cpHtml("pencil", "Edit arrow label"),
        action: { click: () => this.labelEditing.activateConnection(conn) },
      },
      delete: {
        group: "delete",
        title: "Delete connection",
        html: EventStormingContextPadProvider.cpHtml("trash", "Delete connection"),
        action: {
          click: this.focusingCanvas(() =>
            this.modeling.removeElements([conn as unknown as Element]),
          ),
        },
      },
    };
  }

  // The one append entry serves every level: the kind is chosen in the popup after placing, which
  // applies the level filter.
  private stickyEntries(shape: EventStormingShape): ContextPadEntries {
    const startAppend = this.focusingCanvas((event: Event) => {
      const next = this.factory.createProvisional();
      this.create.start(event as MouseEvent, next as unknown as Element, {
        source: shape as unknown as Element,
      });
    });
    const startConnect = this.focusingCanvas((event: Event) => {
      this.connect.start(event as MouseEvent, shape as unknown as Element);
    });
    return {
      append: {
        group: "append",
        title: APPEND_TITLE,
        html: EventStormingContextPadProvider.cpHtml("plus", APPEND_TITLE, true),
        action: { click: startAppend, dragstart: startAppend },
      },
      connect: {
        group: "edit",
        title: "Connect to existing sticky",
        html: EventStormingContextPadProvider.cpHtml(
          "arrow-right",
          "Connect to existing sticky",
          true,
        ),
        action: { click: startConnect, dragstart: startConnect },
      },
      "change-kind": {
        group: "edit",
        title: "Change type",
        html: EventStormingContextPadProvider.cpHtml("replace", "Change type"),
        action: {
          click: (event: Event) => {
            const e = event as MouseEvent;
            this.popupMenu.open(shape as unknown as Element, POPUP_PROVIDER_ID, {
              x: e.clientX,
              y: e.clientY,
            });
          },
        },
      },
    };
  }

  // Only drawings are recoloured here: stickies and notes carry their notation colour.
  private drawingEntries(shape: EventStormingShape): ContextPadEntries {
    const next =
      shape.strokeStyle === "dashed"
        ? "dotted"
        : shape.strokeStyle === "dotted"
          ? undefined
          : "dashed";
    const title = `Line style: ${shape.strokeStyle ?? "solid"} (click to change)`;
    return {
      "stroke-style": {
        group: "edit",
        title,
        html: EventStormingContextPadProvider.cpHtml("line-style", title),
        action: {
          click: this.focusingCanvas(() => this.eventStormingModeling.setStrokeStyle(shape, next)),
        },
      },
      color: {
        group: "edit",
        title: "Color",
        html: EventStormingContextPadProvider.cpHtml("palette", "Color"),
        action: {
          click: (event: Event) => {
            const e = event as MouseEvent;
            this.colorPicker.open(shape, e.clientX, e.clientY);
          },
        },
      },
    };
  }

  // A click on an entry drops the focus to `<body>`, where the board's keys do not act. Entries
  // that open an editor, popup or picker leave the focus to it.
  private focusingCanvas(action: (event: Event) => void): (event: Event) => void {
    return (event) => {
      action(event);
      if (this.canvas) focusCanvasWithoutRing(this.canvas);
    };
  }

  // `draggable` is needed for an entry with a `dragstart`, or diagram-js fires no drag.
  private static cpHtml(icon: LucideIconName, title: string, draggable = false): string {
    return `<div class="entry event-storming-cp-entry"${draggable ? ' draggable="true"' : ""} title="${EventStormingContextPadProvider.escapeAttribute(title)}">${new ChromeIcon(icon).svg()}</div>`;
  }

  /** A title that quotes a sticky's label, which may hold any character, as an HTML attribute. */
  private static escapeAttribute(text: string): string {
    return text
      .replace(/&/g, "&amp;")
      .replace(/"/g, "&quot;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;");
  }
}

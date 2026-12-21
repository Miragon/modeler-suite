import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type {
  ContextPadEntries,
  ContextPadEntry,
  default as ContextPadProvider,
} from "diagram-js/lib/features/context-pad/ContextPadProvider";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import type Connect from "diagram-js/lib/features/connect/Connect";
import type Create from "diagram-js/lib/features/create/Create";
import type AutoPlace from "diagram-js/lib/features/auto-place/AutoPlace";
import type Dragging from "diagram-js/lib/features/dragging/Dragging";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Rules from "diagram-js/lib/features/rules/Rules";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Scheduler from "diagram-js/lib/features/scheduler/Scheduler";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Element, Shape } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import { asTRBL, getMid } from "diagram-js/lib/layout/LayoutUtil";
import {
  DEFAULT_DISTANCE,
  findFreePosition,
  generateGetNextPosition,
} from "diagram-js/lib/features/auto-place/AutoPlaceUtil";
import {
  RELATIONSHIP_PATTERN_SPECS,
  SUBDOMAIN_TYPE_SPECS,
} from "@miragon/context-maps-schema-model";
import type { RelationshipPatternSpec } from "@miragon/context-maps-schema-model";
import {
  isCmContext,
  isCmElement,
  isCmRelationship,
  type CmContext,
  type CmElement,
  type CmRelationship,
} from "../model/index.js";
import type { CmModeling } from "../modeling/index.js";
import type { CmLabelEditing } from "../label-editing/index.js";
import type { CmElementFactory } from "../model/index.js";
import { READ_ONLY_CHANGED_EVENT, type CmReadOnly } from "../read-only/index.js";
import type { CmGestureCancel } from "../gesture-cancel/index.js";
import { contextIconSvg, relationshipIconSvg } from "../draw/index.js";
import { LucideIcon } from "../draw/index.js";
import { CanvasFocus } from "../keyboard/index.js";
import { PATTERN_MENU, PadMenus, ROLES_MENU, SUBDOMAIN_MENU } from "./PadMenus.js";
import { PadPrompt } from "./PadPrompt.js";
import { MarkupWriter } from "@miragon/modeler-diagram-js";

/**
 * The context pad: per-element quick actions for contexts, relationships and a multi-selection, so
 * every embedder gets element-level editing without an inspector of its own. Every change goes
 * through the modeling, so it is undoable.
 */
export default class CmContextPadProvider implements ContextPadProvider {
  static $inject = [
    "contextPad",
    "popupMenu",
    "eventBus",
    "connect",
    "create",
    "autoPlace",
    "rules",
    "dragging",
    "modeling",
    "cmModeling",
    "cmLabelEditing",
    "cmElementFactory",
    "selection",
    "canvas",
    "scheduler",
    "cmReadOnly",
    "cmGestureCancel",
    "elementRegistry",
  ];

  readonly #menus: PadMenus;
  readonly #prompt: PadPrompt;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    contextPad: ContextPad,
    popupMenu: PopupMenu,
    private readonly eventBus: EventBus,
    connect: Connect,
    private readonly create: Create,
    private readonly autoPlace: AutoPlace,
    private readonly rules: Rules,
    private readonly dragging: Dragging,
    private readonly modeling: Modeling,
    private readonly cmModeling: CmModeling,
    private readonly labelEditing: CmLabelEditing,
    private readonly elementFactory: CmElementFactory,
    private readonly selection: Selection,
    private readonly canvas: Canvas,
    private readonly scheduler: Scheduler,
    private readonly readOnly: Pick<CmReadOnly, "isReadOnly">,
    private readonly gestureCancel: Pick<
      CmGestureCancel,
      "isCancellingForClear" | "holdAction" | "whenActionEnded"
    >,
    elementRegistry: ElementRegistry,
  ) {
    // Injected so its connect.* drag handlers exist: the module does not init it eagerly.
    void connect;
    this.#prompt = new PadPrompt(canvas, eventBus, scheduler);
    this.#menus = new PadMenus({
      popupMenu,
      contextPad,
      eventBus,
      canvas,
      elementRegistry,
      selection,
      scheduler,
      readOnly,
      gestureCancel,
      cmModeling,
    });
    contextPad.registerProvider(this);
    // A read-only canvas has no context pad (guide §13.5): nothing it offers may change the map.
    eventBus.on("contextPad.open.allowed", 2000, () =>
      this.readOnly.isReadOnly() ? false : undefined,
    );
    eventBus.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
      if (event.readOnly) {
        this.cancelPrompt();
        popupMenu.close();
        contextPad.close();
        return;
      }
      const selected = selection.get() as Element[];
      if (selected.length === 1) contextPad.open(selected[0]!, true);
      else if (selected.length > 1) contextPad.open(selected, true);
    });
    // Ahead of the canvas removing its container, whose blur would commit the text to a dying map.
    eventBus.on("diagram.destroy", () => this.cancelPrompt());
    // diagram-js's own position ignores occupied slots; this one, at a higher priority, steps down.
    eventBus.on("autoPlace", (event: { source: Shape; shape: Shape }) => {
      const { source, shape } = event;
      const position = {
        x: asTRBL(source).right + DEFAULT_DISTANCE + shape.width / 2,
        y: getMid(source).y,
      };
      return findFreePosition(
        source,
        shape,
        position,
        generateGetNextPosition({ y: { margin: 30, minDistance: 30 } }),
      );
    });
    // A connection's pad flips away from the context its last segment points into.
    eventBus.on("contextPad.create", (event: { target?: unknown; pad?: HTMLElement }) => {
      const { pad, target } = event;
      if (!pad) return;
      let flipX = false;
      let flipY = false;
      if (isCmRelationship(target)) {
        const waypoints = (target.waypoints ?? []) as Point[];
        const last = waypoints[waypoints.length - 1];
        const previous = waypoints[waypoints.length - 2];
        if (last && previous) {
          const dx = last.x - previous.x;
          const dy = last.y - previous.y;
          flipX = Math.abs(dx) >= Math.abs(dy) && dx > 0;
          flipY = Math.abs(dy) > Math.abs(dx) && dy > 0;
        }
      }
      pad.classList.toggle("cm-pad-flip-x", flipX);
      pad.classList.toggle("cm-pad-flip-y", flipY);
    });
    // diagram-js does not clamp the pad to the clipping container; at a lower priority this runs
    // after its own scheduled position update.
    eventBus.on(["contextPad.open", "contextPad.show", "canvas.viewbox.changed"], 250, () =>
      this.clampPadIntoView(),
    );
  }

  private clampPadIntoView(): void {
    void this.scheduler.schedule(() => {
      const container = this.canvas.getContainer();
      const pad = container.querySelector<HTMLElement>(".djs-context-pad.open");
      if (!pad) return;
      const containerBounds = container.getBoundingClientRect();
      const padBounds = pad.getBoundingClientRect();
      const margin = 4;
      const overflowRight = padBounds.right - (containerBounds.right - margin);
      if (overflowRight > 0) {
        pad.style.left = `${parseFloat(pad.style.left || "0") - overflowRight}px`;
      }
      // The flip can carry a connection's pad past the left border.
      const overflowLeft = containerBounds.left + margin - padBounds.left;
      if (overflowLeft > 0) {
        pad.style.left = `${parseFloat(pad.style.left || "0") + overflowLeft}px`;
      }
      // Never past the top: a stack taller than the canvas keeps its top actions reachable.
      let shiftY = 0;
      const overflowBottom = padBounds.bottom - (containerBounds.bottom - margin);
      if (overflowBottom > 0) shiftY = -overflowBottom;
      const overflowTop = containerBounds.top + margin - (padBounds.top + shiftY);
      if (overflowTop > 0) shiftY += overflowTop;
      if (shiftY !== 0) {
        pad.style.top = `${parseFloat(pad.style.top || "0") + shiftY}px`;
      }
    }, "cmContextPad#clampIntoView");
  }

  getContextPadEntries(element: Element): ContextPadEntries {
    if (this.readOnly.isReadOnly()) return {};
    if (isCmContext(element)) return this.contextEntries(element);
    if (isCmRelationship(element)) return this.relationshipEntries(element);
    return {};
  }

  getMultiElementContextPadEntries(elements: Element[]): ContextPadEntries {
    if (this.readOnly.isReadOnly()) return {};
    const cmElements = elements.filter(isCmElement);
    if (cmElements.length !== elements.length) return {};
    return { delete: this.deleteEntry(cmElements, "Delete selection") };
  }

  private contextEntries(context: CmContext): ContextPadEntries {
    const spec = context.subdomainType ? SUBDOMAIN_TYPE_SPECS[context.subdomainType] : undefined;
    return {
      "append-context": {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          new LucideIcon("square-plus").chrome(),
          "Append a connected context: click to place automatically, drag to position",
          { draggable: true },
        ),
        action: {
          click: (event: Event) => this.appendContext(event, context),
          dragstart: (event: Event) => this.startAppend(event, context),
        },
      },
      connect: {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          new LucideIcon("arrow-right").chrome(),
          "Connect to another context",
          {
            draggable: true,
          },
        ),
        action: {
          click: (event: Event) => this.startConnect(event, context, true),
          dragstart: (event: Event) => this.startConnect(event, context, false),
        },
      },
      "subdomain-type": {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          contextIconSvg(context.subdomainType),
          `Change subdomain type (currently ${spec?.label ?? "unclassified"})`,
        ),
        action: {
          click: (event: Event) =>
            this.#menus.open(event, context, SUBDOMAIN_MENU, "Subdomain type"),
        },
      },
      team: {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          new LucideIcon("users").chrome(),
          `Set owning team (currently ${context.team ?? "none"})`,
        ),
        action: { click: () => this.labelEditing.activateTeam(context) },
      },
      "edit-label": this.editLabelEntry(context, "Rename context"),
      description: this.descriptionEntry(context, "Purpose, ubiquitous language, notes…"),
      delete: this.deleteEntry([context], "Delete context"),
    };
  }

  /**
   * Connect#start without diagram-js's click trap: Chromium suppresses the gesture-ending click when
   * the connect re-rendered the pressed element, and the unconsumed trap would swallow the next one.
   * The click variant blocks the one element.click that follows instead, so it does not select the
   * target over the new relationship.
   */
  private startConnect(event: Event, source: CmContext, viaClick: boolean): void {
    this.dragging.init(event as MouseEvent, "connect", {
      autoActivate: viaClick,
      trapClick: false,
      data: {
        shape: source,
        context: { start: source, connectionStart: getMid(source) },
      },
    });
    new CanvasFocus(this.canvas).afterEntry(event);
    if (viaClick) {
      const swallowGestureClick = () => false;
      this.eventBus.once("connect.cleanup", 250, () => {
        this.eventBus.once("element.click", 10000, swallowGestureClick);
        const disarm = (): void => this.eventBus.off("element.click", swallowGestureClick);
        // The gesture ends on the finishing click's mousedown; its click comes after the mouseup.
        document.addEventListener("mouseup", () => setTimeout(disarm, 0), {
          capture: true,
          once: true,
        });
        // diagram-js's ClickTrap window: a click that never comes must not block a later one.
        setTimeout(disarm, 400);
      });
    }
    // The drag clears the selection; the source stays selected unless a clear cancelled it.
    this.eventBus.once("connect.cleanup", 250, () => {
      if (this.gestureCancel.isCancellingForClear()) return;
      if (this.selection.get().length === 0) this.selection.select(source);
    });
  }

  /** A click auto-places the new context; then the subdomain-type menu opens. */
  private appendContext(event: Event, source: CmContext): void {
    const shape = this.elementFactory.createNewContext();
    // CmRules answers with the relationship's attrs, which stamp the connection.
    const connection = this.rules.allowed("connection.create", {
      source,
      target: shape,
    }) as unknown as false | null | Record<string, unknown>;
    const appended = this.autoPlace.append(
      source,
      shape,
      connection && typeof connection === "object" ? { connection } : {},
    ) as unknown as CmContext;
    new CanvasFocus(this.canvas).afterEntry(event);
    this.#menus.openTypeMenu(appended);
  }

  private startAppend(event: Event, source: CmContext): void {
    const shape = this.elementFactory.createNewContext();
    const onCreated = () => this.#menus.openTypeMenu(shape);
    this.eventBus.once("create.end", 250, onCreated);
    // Else a cancelled create's listener would fire on the next palette create.
    this.eventBus.once("create.cleanup", () => this.eventBus.off("create.end", onCreated));
    this.create.start(event as MouseEvent, shape, { source });
    new CanvasFocus(this.canvas).afterEntry(event);
  }

  /** Remembers the menu a user action keeps open, before an import closes it. */
  suspendMenu(): void {
    this.#menus.suspend();
  }

  /** Reopens the remembered menu on the element the import put under the same id. */
  resumeMenu(): void {
    this.#menus.resume();
  }

  /**
   * Closes an open description prompt without saving it (an import replaces its element, or the
   * diagram is destroyed).
   */
  cancelPrompt(): void {
    this.#prompt.cancel();
  }

  private relationshipEntries(relationship: CmRelationship): ContextPadEntries {
    // An unknown pattern still opens the pad, so the pattern menu can repair it.
    const spec = RELATIONSHIP_PATTERN_SPECS[relationship.pattern] as
      RelationshipPatternSpec | undefined;
    const entries: ContextPadEntries = {
      pattern: {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          relationshipIconSvg(spec?.pattern),
          `Change pattern (currently ${spec?.label ?? relationship.pattern})`,
        ),
        action: {
          click: (event: Event) =>
            this.#menus.open(event, relationship, PATTERN_MENU, "Relationship pattern"),
        },
      },
    };
    if (spec && !spec.symmetric) {
      entries.roles = {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          new LucideIcon("sliders-horizontal").chrome(),
          "Edit integration roles: OHS/PL upstream, ACL/CF downstream",
        ),
        action: {
          click: (event: Event) =>
            this.#menus.open(event, relationship, ROLES_MENU, "Integration roles"),
        },
      };
      entries["swap-ends"] = {
        group: "edit",
        html: CmContextPadProvider.#padEntryHtml(
          new LucideIcon("arrow-left-right").chrome(),
          "Swap ends: reverse upstream/downstream",
        ),
        action: {
          click: (event: Event) => {
            this.cmModeling.swapEnds(relationship);
            new CanvasFocus(this.canvas).afterEntry(event);
          },
        },
      };
    }
    entries["edit-label"] = this.editLabelEntry(relationship, "Edit label");
    entries.description = this.descriptionEntry(relationship, "What flows here, contracts, notes…");
    entries.delete = this.deleteEntry([relationship], "Delete relationship");
    return entries;
  }

  private editLabelEntry(element: CmElement, title: string): ContextPadEntry {
    return {
      group: "edit",
      html: CmContextPadProvider.#padEntryHtml(
        new LucideIcon("pencil").chrome(),
        `${title}: edit the name in place`,
      ),
      action: { click: () => this.labelEditing.activate(element) },
    };
  }

  private descriptionEntry(element: CmElement, placeholder: string): ContextPadEntry {
    return {
      group: "edit",
      html: CmContextPadProvider.#padEntryHtml(
        new LucideIcon("text-align-start").chrome(),
        "Edit description",
      ),
      action: {
        click: (event: Event) =>
          this.#prompt.open(event, {
            value: element.description ?? "",
            placeholder,
            label: "Description",
            multiline: true,
            onCommit: (value) => this.cmModeling.setDescription(element, value || undefined),
          }),
      },
    };
  }

  private deleteEntry(elements: CmElement[], title: string): ContextPadEntry {
    return {
      group: "delete",
      html: CmContextPadProvider.#padEntryHtml(new LucideIcon("trash").chrome(), title, {
        danger: true,
      }),
      action: {
        click: (event: Event) => {
          this.modeling.removeElements(elements as Element[]);
          new CanvasFocus(this.canvas).afterEntry(event);
        },
      },
    };
  }

  static #padEntryHtml(
    icon: string,
    title: string,
    options: { draggable?: boolean; danger?: boolean } = {},
  ): string {
    const draggable = options.draggable ? ` draggable="true"` : "";
    const danger = options.danger ? " cm-pad-entry--danger" : "";
    const label = MarkupWriter.escape(title);
    return `<div class="entry cm-pad-entry${danger}"${draggable} title="${label}" aria-label="${label}">${icon}</div>`;
  }
}

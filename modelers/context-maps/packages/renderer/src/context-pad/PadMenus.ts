import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import type { PopupMenuTarget } from "diagram-js/lib/features/popup-menu/PopupMenu";
import type { PopupMenuEntries } from "diagram-js/lib/features/popup-menu/PopupMenuProvider";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type Scheduler from "diagram-js/lib/features/scheduler/Scheduler";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Element } from "diagram-js/lib/model/Types";
import type { Point } from "diagram-js/lib/util/Types";
import {
  ALL_PATTERN_SPECS,
  ALL_SUBDOMAIN_SPECS,
  DOWNSTREAM_ROLES,
  DOWNSTREAM_ROLE_SPECS,
  RELATIONSHIP_PATTERN_SPECS,
  UPSTREAM_ROLES,
  UPSTREAM_ROLE_SPECS,
} from "@miragon/context-maps-schema-model";
import type {
  DownstreamRole,
  RelationshipPatternSpec,
  UpstreamRole,
} from "@miragon/context-maps-schema-model";
import { isCmContext, isCmRelationship, type CmContext, type CmElement } from "../model/index.js";
import type { CmModeling } from "../modeling/index.js";
import type { CmReadOnly } from "../read-only/index.js";
import type { CmGestureCancel } from "../gesture-cancel/index.js";
import { contextIconSvg, relationshipIconSvg, roleChipSvg } from "../draw/index.js";
import { leaveKeysOnHiddenMenuToPage } from "@miragon/modeler-diagram-js";

export const SUBDOMAIN_MENU = "cm-subdomain-menu";
export const PATTERN_MENU = "cm-pattern-menu";
export const ROLES_MENU = "cm-roles-menu";

/** The menus a user action leaves open: the type after an append, the roles after a toggle. */
const FOLLOW_UP_MENUS = {
  [SUBDOMAIN_MENU]: { padEntry: "subdomain-type", title: "Subdomain type" },
  [ROLES_MENU]: { padEntry: "roles", title: "Integration roles" },
} as const;

type FollowUpMenuId = keyof typeof FOLLOW_UP_MENUS;

interface FollowUpMenu {
  elementId: string;
  menuId: FollowUpMenuId;
}

const FOLLOW_UP_MENU_STEP = "cmContextPad#followUpMenu";

const ACTIVE_CLASS = "cm-popup-active";
export const MENU_GAP = 8;

/** Why OHS / CF are unavailable while the pattern is customer-supplier. */
const CUSTOMER_SUPPLIER_BLOCKERS: Partial<Record<UpstreamRole | DownstreamRole, string>> = {
  OHS: "Open Host Service is one-size-fits-all and not applicable in a customer-supplier relationship.",
  CF: "Conformist is not applicable in a customer-supplier relationship; a customer can negotiate.",
};

export interface PadMenuServices {
  readonly popupMenu: PopupMenu;
  readonly contextPad: ContextPad;
  readonly eventBus: EventBus;
  readonly canvas: Canvas;
  readonly elementRegistry: ElementRegistry;
  readonly selection: Selection;
  readonly scheduler: Scheduler;
  readonly readOnly: Pick<CmReadOnly, "isReadOnly">;
  readonly gestureCancel: Pick<CmGestureCancel, "holdAction" | "whenActionEnded">;
  readonly cmModeling: CmModeling;
}

/**
 * The popup menus of the context pad: subdomain type, relationship pattern and integration roles,
 * and the follow-up menus a user action leaves open across the imports that wait for it.
 */
export class PadMenus {
  readonly #popupMenu: PopupMenu;
  readonly #contextPad: ContextPad;
  readonly #canvas: Canvas;
  readonly #elementRegistry: ElementRegistry;
  readonly #selection: Selection;
  readonly #scheduler: Scheduler;
  readonly #readOnly: Pick<CmReadOnly, "isReadOnly">;
  readonly #gestureCancel: Pick<CmGestureCancel, "holdAction" | "whenActionEnded">;
  readonly #cmModeling: CmModeling;

  #currentMenu?: { element: CmElement; menuId: string; title: string; position: Point };

  /** The menu a running user action keeps open, until the imports that waited for it have run. */
  #followUpMenu?: FollowUpMenu;
  #suspendedMenu?: FollowUpMenu;
  #releaseMenuStep?: () => void;

  constructor(services: PadMenuServices) {
    this.#popupMenu = services.popupMenu;
    this.#contextPad = services.contextPad;
    this.#canvas = services.canvas;
    this.#elementRegistry = services.elementRegistry;
    this.#selection = services.selection;
    this.#scheduler = services.scheduler;
    this.#readOnly = services.readOnly;
    this.#gestureCancel = services.gestureCancel;
    this.#cmModeling = services.cmModeling;
    services.eventBus.on("popupMenu.close", () => {
      this.#followUpMenu = undefined;
    });
    const popupMenu = services.popupMenu;
    popupMenu.registerProvider(SUBDOMAIN_MENU, {
      getPopupMenuEntries: (target: PopupMenuTarget) => this.#subdomainMenuEntries(target),
    });
    popupMenu.registerProvider(PATTERN_MENU, {
      getPopupMenuEntries: (target: PopupMenuTarget) => this.#patternMenuEntries(target),
    });
    popupMenu.registerProvider(ROLES_MENU, {
      getPopupMenuEntries: (target: PopupMenuTarget) => this.#rolesMenuEntries(target),
    });
    leaveKeysOnHiddenMenuToPage(popupMenu);
  }

  /**
   * A task later, once the pad is placed. The menu is the append's last step: an import from its
   * change listener waits for it and reopens it on the context with the same id; one that already
   * replaced the context has the menu follow it there.
   */
  openTypeMenu(context: CmContext): void {
    const menu: FollowUpMenu = { elementId: context.id, menuId: SUBDOMAIN_MENU };
    this.#scheduleMenuStep(() => {
      const replaced = this.#elementRegistry.get(context.id) !== context;
      if (replaced) this.#followMenu(menu);
      else this.#openMenuOnPad(context, menu.menuId);
    });
  }

  /** Selects the element with the menu's id while nothing is selected, then opens it on its pad. */
  #followMenu(menu: FollowUpMenu): void {
    const current = this.#elementRegistry.get(menu.elementId);
    const fits = menu.menuId === SUBDOMAIN_MENU ? isCmContext(current) : isCmRelationship(current);
    if (!fits || this.#readOnly.isReadOnly()) return;
    if (this.#selection.get().length === 0) this.#selection.select(current as unknown as Element);
    this.#scheduleMenuStep(() => this.#openMenuOnPad(current as CmElement, menu.menuId));
  }

  /** A task later; it holds the user's action, so an import from its listener waits for it. */
  #scheduleMenuStep(step: () => void): void {
    const release = this.#gestureCancel.holdAction();
    const replaced = this.#releaseMenuStep;
    this.#releaseMenuStep = release;
    replaced?.();
    void this.#scheduler.schedule(() => {
      try {
        step();
      } finally {
        if (this.#releaseMenuStep === release) this.#releaseMenuStep = undefined;
        release();
      }
    }, FOLLOW_UP_MENU_STEP);
  }

  #openMenuOnPad(element: CmElement, menuId: FollowUpMenuId): void {
    if (!this.#contextPad.isOpen(element as unknown as Element)) return;
    const { padEntry, title } = FOLLOW_UP_MENUS[menuId];
    const entry = this.#canvas
      .getContainer()
      .querySelector<HTMLElement>(`.djs-context-pad.open [data-action="${padEntry}"]`);
    if (!entry) return;
    this.#openMenuBeside(entry.getBoundingClientRect(), element, menuId, title);
    this.#keepOpenAcrossWaitingImports(element, menuId);
  }

  /** Only the imports that wait for the action reopen it: a later one may come when the user moved on. */
  #keepOpenAcrossWaitingImports(element: CmElement, menuId: FollowUpMenuId): void {
    if (!this.#popupMenu.isOpen()) return;
    const menu: FollowUpMenu = { elementId: element.id, menuId };
    this.#followUpMenu = menu;
    const forget = (): void => {
      if (this.#followUpMenu === menu) this.#followUpMenu = undefined;
    };
    const actionEnded = this.#gestureCancel.whenActionEnded();
    if (actionEnded) void actionEnded.then(forget);
    else forget();
  }

  /** Remembers the menu a user action keeps open, before an import closes it. */
  suspend(): void {
    this.#suspendedMenu = this.#followUpMenu;
  }

  /** Reopens the remembered menu on the element the import put under the same id. */
  resume(): void {
    const menu = this.#suspendedMenu;
    this.#suspendedMenu = undefined;
    if (menu) this.#scheduleMenuStep(() => this.#followMenu(menu));
  }

  open(event: Event, element: CmElement, menuId: string, title: string): void {
    const anchor = ((event as { delegateTarget?: EventTarget }).delegateTarget ??
      event.target) as HTMLElement;
    this.#openMenuBeside(anchor.getBoundingClientRect(), element, menuId, title);
  }

  /**
   * Beside the entry, as below it would cover the pad. PopupMenu flips a menu at the right edge back
   * over the pad, so it moves fully left of it instead; the popup applies its position only once.
   */
  #openMenuBeside(entryBounds: DOMRect, element: CmElement, menuId: string, title: string): void {
    const position = { x: entryBounds.right + MENU_GAP, y: entryBounds.top };
    this.#popupMenu.open(element, menuId, position, { title });
    const popup = document.querySelector<HTMLElement>(".djs-popup");
    const popupBounds = popup?.getBoundingClientRect();
    if (popup && popupBounds && popupBounds.left < entryBounds.right) {
      position.x = Math.max(MENU_GAP, entryBounds.left - MENU_GAP - popupBounds.width);
      popup.style.left = `${position.x}px`;
    }
    this.#currentMenu = { element, menuId, title, position };
  }

  /** `commandStack.changed` closes every popup, but the roles menu survives a toggle. */
  #reopenMenu(element: CmElement, menuId: FollowUpMenuId): void {
    const menu = this.#currentMenu;
    if (!menu || menu.menuId !== menuId || menu.element !== element) return;
    this.#popupMenu.open(element, menuId, menu.position, { title: menu.title });
    this.#keepOpenAcrossWaitingImports(element, menuId);
  }

  #subdomainMenuEntries(target: PopupMenuTarget): PopupMenuEntries {
    if (!isCmContext(target)) return {};
    const current = target.subdomainType;
    const entries: PopupMenuEntries = {};
    for (const spec of ALL_SUBDOMAIN_SPECS) {
      entries[`type-${spec.type}`] = {
        label: spec.label,
        description: spec.description,
        imageHtml: contextIconSvg(spec.type),
        ...(spec.type === current ? { className: ACTIVE_CLASS } : {}),
        action: () => {
          if (spec.type !== current) this.#cmModeling.setSubdomainType(target, spec.type);
        },
      };
    }
    entries["type-none"] = {
      label: "Unclassified",
      description: "No subdomain classification.",
      imageHtml: contextIconSvg(),
      ...(current === undefined ? { className: ACTIVE_CLASS } : {}),
      action: () => {
        if (current !== undefined) this.#cmModeling.setSubdomainType(target, undefined);
      },
    };
    return entries;
  }

  #patternMenuEntries(target: PopupMenuTarget): PopupMenuEntries {
    if (!isCmRelationship(target)) return {};
    const current = target.pattern;
    const entries: PopupMenuEntries = {};
    for (const spec of ALL_PATTERN_SPECS) {
      entries[`pattern-${spec.pattern}`] = {
        label: spec.label,
        description: spec.description,
        imageHtml: relationshipIconSvg(spec.pattern),
        ...(spec.pattern === current ? { className: ACTIVE_CLASS } : {}),
        action: () => {
          if (spec.pattern !== current) this.#cmModeling.setPattern(target, spec.pattern);
        },
      };
    }
    return entries;
  }

  #rolesMenuEntries(target: PopupMenuTarget): PopupMenuEntries {
    if (!isCmRelationship(target)) return {};
    const spec = RELATIONSHIP_PATTERN_SPECS[target.pattern] as RelationshipPatternSpec | undefined;
    if (!spec || spec.symmetric) return {};
    const customerSupplier = target.pattern === "customer-supplier";
    const upstream = target.upstreamRoles ?? [];
    const downstream = target.downstreamRoles ?? [];
    const entries: PopupMenuEntries = {};

    for (const role of UPSTREAM_ROLES) {
      const active = upstream.includes(role);
      const blocker = customerSupplier ? CUSTOMER_SUPPLIER_BLOCKERS[role] : undefined;
      // A blocked role already set stays clickable: removing it is the repair.
      const blocked = blocker !== undefined && !active;
      entries[`upstream-${role}`] = {
        label: UPSTREAM_ROLE_SPECS[role].label,
        description: blocker
          ? active
            ? `${blocker} Click to remove it.`
            : blocker
          : UPSTREAM_ROLE_SPECS[role].description,
        imageHtml: roleChipSvg(role),
        group: { id: "upstream", name: "Upstream (from): OHS and/or PL" },
        ...(blocked ? { disabled: true } : {}),
        ...(active ? { className: ACTIVE_CLASS } : {}),
        action: () => {
          if (blocked) return;
          this.#cmModeling.setUpstreamRoles(
            target,
            active ? upstream.filter((existing) => existing !== role) : [...upstream, role],
          );
          this.#reopenMenu(target, ROLES_MENU);
        },
      };
    }
    for (const role of DOWNSTREAM_ROLES) {
      const active = downstream.includes(role);
      const blocker = customerSupplier ? CUSTOMER_SUPPLIER_BLOCKERS[role] : undefined;
      const blocked = blocker !== undefined && !active;
      entries[`downstream-${role}`] = {
        label: DOWNSTREAM_ROLE_SPECS[role].label,
        description: blocker
          ? active
            ? `${blocker} Click to remove it.`
            : blocker
          : DOWNSTREAM_ROLE_SPECS[role].description,
        imageHtml: roleChipSvg(role),
        group: { id: "downstream", name: "Downstream (to): ACL or CF, not both" },
        ...(blocked ? { disabled: true } : {}),
        ...(active ? { className: ACTIVE_CLASS } : {}),
        action: () => {
          if (blocked) return;
          this.#cmModeling.setDownstreamRoles(target, active ? [] : [role]);
          this.#reopenMenu(target, ROLES_MENU);
        },
      };
    }
    return entries;
  }
}

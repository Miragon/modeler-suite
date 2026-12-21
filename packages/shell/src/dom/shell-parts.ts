import type { Platform, ShellMessages, ToastRequest } from "../core/index.js";
import { ElementFactory } from "./element.js";
import { type ProblemsPopover, ShellProblemsPopover } from "./feedback/problems-popover.js";
import { ShellToaster } from "./feedback/toaster.js";
import type { WebAppearanceController } from "./feedback/web-appearance.js";
import { ShellEmptyHint } from "./hint.js";
import { ShellInspector } from "./inspector.js";
import { IslandFocus } from "./island-focus.js";
import { ShellKeys } from "./keys.js";
import type { Ledger } from "./ledger.js";
import { ShellLegend } from "./legend.js";
import { type MenuGroupName, ShellMenu } from "./menu.js";
import { ShellProblemsPill } from "./problems-pill.js";
import { ShellStatusBox } from "./status.js";
import { ShellTooltip } from "./tooltip.js";
import type { MenuCheckboxEntry, MenuEntry, ShellOptions, ToastHandle } from "./types.js";
import { WebDropZone } from "./web/drop-zone.js";
import { WebEmptyState } from "./web/empty-state.js";
import { WebLegalLine } from "./web/legal.js";
import { WebMenuGroups } from "./web/menu-groups.js";
import { WebPrimaryAction } from "./web/primary.js";
import { ShellZoomPanel } from "./zoom-panel.js";

/** What the parts of a mount read of it, and what they ask of it. */
export interface ShellPartsContext {
  readonly root: HTMLElement;
  readonly options: ShellOptions;
  readonly ledger: Ledger;
  /** The mount's page-unique number, in every id of its parts. */
  readonly index: number;
  readonly messages: ShellMessages;
  readonly platform: Platform;
  readonly lang: string;
  readonly appearance: WebAppearanceController | undefined;
  readonly darkCapable: boolean;
  setState(name: string, value: string | null): void;
  isReadOnly(): boolean;
  focusCanvas(): boolean;
  focusCanvasOrTrigger(): void;
  setEmptyStateShown(shown: boolean): void;
  placeHint(): void;
  updateBottomRow(): void;
  toast(request: ToastRequest): ToastHandle;
}

/**
 * The chrome's parts of one mount, built and placed in the DOM order of guide §5.14; each is
 * destroyed with the mount.
 */
export class ShellParts {
  readonly layer: HTMLElement;
  readonly tooltip: ShellTooltip;
  readonly legend: ShellLegend | undefined;
  readonly menu: ShellMenu;
  readonly primary: WebPrimaryAction | undefined;
  readonly canvas: HTMLElement;
  readonly status: ShellStatusBox;
  readonly hint: ShellEmptyHint | undefined;
  readonly hintFocus: IslandFocus;
  readonly emptyState: WebEmptyState | undefined;
  readonly cardFocus: IslandFocus;
  readonly inspector: ShellInspector | undefined;
  readonly pill: ShellProblemsPill | undefined;
  readonly popover: ProblemsPopover | undefined;
  readonly legal: WebLegalLine | undefined;
  readonly zoomPanel: ShellZoomPanel;
  readonly toaster: ShellToaster | undefined;
  readonly #context: ShellPartsContext;
  readonly #ownerDocument: Document;
  readonly #web: boolean;

  constructor(context: ShellPartsContext) {
    const { root, ledger, options, index } = context;
    this.#context = context;
    const ownerDocument = (this.#ownerDocument = root.ownerDocument);
    this.#web = options.host === "web";
    const layer = (this.layer = new ElementFactory(ownerDocument).create("div", {
      class: "cd-shell-layer",
    }));
    ledger.defer(() => layer.remove());
    this.tooltip = new ShellTooltip({ root, layer, id: `cd-shell-tooltip-${index}` });
    this.#defer(this.tooltip);
    this.legend = this.#createLegend();
    this.menu = this.#createMenu();
    this.primary = this.#createPrimary();
    this.canvas = this.#prepareCanvas();
    this.status = new ShellStatusBox(ownerDocument);
    this.#defer(this.status);
    this.hint = options.emptyHint
      ? new ShellEmptyHint(ownerDocument, context.messages, options.emptyHint)
      : undefined;
    this.#defer(this.hint);
    this.hintFocus = new IslandFocus(ownerDocument, this.hint?.element);
    this.emptyState = this.#createEmptyState();
    this.cardFocus = new IslandFocus(ownerDocument, this.emptyState?.element);
    this.inspector = this.#createInspector();
    this.pill = this.#createPill();
    this.popover = this.#createPopover();
    this.legal = this.#createLegal();
    this.zoomPanel = this.#createZoomPanel();
    this.toaster = this.#createToaster();
    this.#placeParts();
    this.#defer(this.#createDropZone());
  }

  static #defined(element: HTMLElement | undefined): element is HTMLElement {
    return element !== undefined;
  }

  /** Destroys a part with the mount. */
  #defer(part: { destroy(): void } | undefined): void {
    if (part) this.#context.ledger.defer(() => part.destroy());
  }

  #createLegend(): ShellLegend | undefined {
    const legendOptions = this.#context.options.legend;
    const legend = legendOptions
      ? new ShellLegend({
          ownerDocument: this.#ownerDocument,
          messages: this.#context.messages,
          tooltip: this.tooltip,
          titleId: `cd-shell-legend-title-${this.#context.index}`,
          options: legendOptions,
          onChange: (open) => {
            this.#context.setState("data-legend", open ? "open" : null);
            this.#context.placeHint();
            this.menu.refresh();
          },
          focusAfterClose: () => this.menu.trigger.focus(),
        })
      : undefined;
    this.#defer(legend);
    return legend;
  }

  /** What the shell adds to the menu: File and Appearance in the web host, the Legend checkbox. */
  #shellEntries(): (group: MenuGroupName) => readonly MenuEntry[] {
    const legend = this.legend;
    const legendEntry: MenuCheckboxEntry | undefined =
      legend && this.#context.options.legend?.menuEntry !== false
        ? {
            kind: "checkbox",
            id: "legend",
            label: this.#context.messages.legend,
            checked: () => legend.isOpen(),
            onToggle: (checked) => legend.setOpen(checked),
            keepEnabledWhenReadOnly: true,
          }
        : undefined;
    const shellModelEntries: readonly MenuCheckboxEntry[] = legendEntry ? [legendEntry] : [];
    const groups = new WebMenuGroups(this.#context.messages);
    const fileEntries: readonly MenuEntry[] =
      this.#web && this.#context.options.file
        ? groups.fileMenuEntries(this.#context.options.file)
        : [];
    const appearanceEntries: readonly MenuEntry[] =
      this.#context.appearance && this.#context.darkCapable
        ? groups.appearanceMenuEntries(this.#context.appearance)
        : [];
    return (group) => {
      if (group === "file") return fileEntries;
      if (group === "model") return shellModelEntries;
      if (group === "appearance") return appearanceEntries;
      return [];
    };
  }

  #createMenu(): ShellMenu {
    const messages = this.#context.messages;
    const menu = new ShellMenu({
      root: this.#context.root,
      layer: this.layer,
      id: `cd-shell-menu-${this.#context.index}`,
      messages,
      tooltip: this.tooltip,
      groups: this.#context.options.menu ?? {},
      shellEntries: this.#shellEntries(),
      isReadOnly: () => this.#context.isReadOnly(),
      focusCanvas: () => this.#context.focusCanvas(),
    });
    this.#defer(menu);
    this.#context.ledger.defer(
      this.tooltip.attach(menu.trigger, () => (menu.isOpen() ? null : { label: messages.menu })),
    );
    return menu;
  }

  #createPrimary(): WebPrimaryAction | undefined {
    const primary =
      this.#web && this.#context.options.primary
        ? new WebPrimaryAction({
            ownerDocument: this.#ownerDocument,
            messages: this.#context.messages,
            tooltip: this.tooltip,
            options: this.#context.options.primary,
            focusCanvas: () => this.#context.focusCanvas(),
          })
        : undefined;
    this.#defer(primary);
    return primary;
  }

  #prepareCanvas(): HTMLElement {
    const ledger = this.#context.ledger;
    const given = this.#context.options.canvas;
    const canvas = given ?? new ElementFactory(this.#ownerDocument).create("div");
    ledger.addClass(canvas, "cd-shell-canvas");
    // An own page needs a main landmark; the diagram is its content. A foreign page has its own.
    if (this.#web && !canvas.hasAttribute("role")) ledger.attribute(canvas, "role", "main");
    if (!given) ledger.defer(() => canvas.remove());
    return canvas;
  }

  #createEmptyState(): WebEmptyState | undefined {
    const options = this.#context.options;
    const emptyState =
      this.#web && options.emptyState
        ? new WebEmptyState({
            ownerDocument: this.#ownerDocument,
            messages: this.#context.messages,
            options: options.emptyState,
            dropHint: options.dropZone
              ? (options.emptyState.dropHint ?? this.#context.messages.dropHint)
              : undefined,
            open: options.file?.open,
            titleId: `cd-shell-empty-state-title-${this.#context.index}`,
            onLeave: () => this.#context.setEmptyStateShown(false),
          })
        : undefined;
    this.#defer(emptyState);
    return emptyState;
  }

  #createInspector(): ShellInspector | undefined {
    const inspector = this.#context.options.inspector
      ? new ShellInspector(this.#ownerDocument, this.#context.options.inspector, (open) => {
          this.#context.setState("data-inspector", open ? "open" : null);
          // Up to 760px the sheet hides zoom panel and pill, so the toasts' bottom row changes.
          this.#context.updateBottomRow();
          this.#context.placeHint();
        })
      : undefined;
    this.#defer(inspector);
    return inspector;
  }

  #createPill(): ShellProblemsPill | undefined {
    const problemsOptions = this.#context.options.problems;
    const pill = problemsOptions
      ? new ShellProblemsPill({
          ownerDocument: this.#ownerDocument,
          messages: this.#context.messages,
          lang: this.#context.lang,
          tooltip: this.tooltip,
          showTooltip: this.#context.options.host === "ide",
          onActivate: () => {
            if (this.popover) this.popover.toggle();
            else problemsOptions.onActivate?.();
          },
        })
      : undefined;
    this.#defer(pill);
    return pill;
  }

  /** The web app lists its problems itself; an embedding host only when it has no list of its own. */
  #createPopover(): ProblemsPopover | undefined {
    const { host, problems } = this.#context.options;
    const pill = this.pill;
    if (!pill || !(this.#web || (host === "embedded" && !problems?.onActivate))) return undefined;
    const popover = new ShellProblemsPopover({
      ownerDocument: this.#ownerDocument,
      root: this.#context.root,
      layer: this.layer,
      pill: pill.element,
      id: `cd-shell-problems-${this.#context.index}`,
      titleId: `cd-shell-problems-title-${this.#context.index}`,
      messages: this.#context.messages,
      onSelectItem: problems?.onSelectItem,
    });
    this.#defer(popover);
    return popover;
  }

  #createLegal(): WebLegalLine | undefined {
    const legal = this.#web
      ? new WebLegalLine({
          ownerDocument: this.#ownerDocument,
          messages: this.#context.messages,
          options: this.#context.options.legal ?? {},
          idPrefix: `cd-shell-legal-${this.#context.index}`,
        })
      : undefined;
    this.#defer(legal);
    return legal;
  }

  #createZoomPanel(): ShellZoomPanel {
    const zoomPanel = new ShellZoomPanel({
      ownerDocument: this.#ownerDocument,
      messages: this.#context.messages,
      lang: this.#context.lang,
      platform: this.#context.platform,
      tooltip: this.tooltip,
      focusCanvas: () => this.#context.focusCanvas(),
      fullScreen: this.#context.options.fullScreen,
    });
    this.#defer(zoomPanel);
    return zoomPanel;
  }

  // The IDE and the embedding host own all feedback (guide §5.2, §9, §13.5): no stack, no regions.
  #createToaster(): ShellToaster | undefined {
    const toaster = this.#web
      ? new ShellToaster({
          ownerDocument: this.#ownerDocument,
          messages: this.#context.messages,
          idPrefix: `cd-shell-toast-${this.#context.index}`,
          focusFallback: () => this.#context.focusCanvasOrTrigger(),
          onChange: () => this.#context.updateBottomRow(),
        })
      : undefined;
    this.#defer(toaster);
    return toaster;
  }

  #placeParts(): void {
    const toaster = this.toaster;
    this.#context.root.prepend(
      ...[this.menu.trigger, this.primary?.element, this.canvas].filter(ShellParts.#defined),
    );
    this.#context.root.append(
      ...[
        this.status.element,
        this.hint?.element,
        this.emptyState?.element,
        this.inspector?.element,
        this.pill?.element,
        this.legend?.element,
        this.legal?.element,
        this.zoomPanel.element,
      ].filter(ShellParts.#defined),
      this.layer,
      ...[toaster?.announcer, toaster?.element].filter(ShellParts.#defined),
    );
  }

  #createDropZone(): WebDropZone | undefined {
    const dropZone = this.#context.options.dropZone;
    if (!this.#web || !dropZone) return undefined;
    return new WebDropZone({
      ownerDocument: this.#ownerDocument,
      layer: this.layer,
      messages: this.#context.messages,
      lang: this.#context.lang,
      options: dropZone,
      modalOpen: () => ShellKeys.isModalOpen(this.#ownerDocument),
      toast: (request) => this.#context.toast(request),
      setState: (state) => this.#context.setState("data-drop", state),
    });
  }
}

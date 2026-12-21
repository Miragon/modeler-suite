import {
  detectPlatform,
  resolveMessages,
  withChromeShortcuts,
  type Platform,
  type ShellMessages,
  type ShortcutGroup,
  type Theme,
  type ToastRequest,
  type ZoomTarget,
} from "../core/index.js";
import type { OwnedShellDialog, ShellDialog } from "./dialog.js";
import { WebAppearance, type WebAppearanceController } from "./feedback/web-appearance.js";
import { ShellKeys } from "./keys.js";
import { Ledger } from "./ledger.js";
import { PaletteSlot } from "./palette-slot.js";
import { PartHandles } from "./part-handles.js";
import { ReadOnlyLock } from "./read-only-lock.js";
import { ShellLayout } from "./shell-layout.js";
import { ShellParts } from "./shell-parts.js";
import { ShellShortcutsDialog } from "./shortcuts-dialog.js";
import type {
  PaletteRegistration,
  ProblemSummary,
  ShellHandle,
  ShellOptions,
  ToastHandle,
} from "./types.js";

// Page-global: every modeler bundles its own copy of the shell (and the CJS entries inline one each),
// and two shells on one foreign page must not share element ids.
const MOUNT_COUNTER = Symbol.for("@miragon/modeler-shell.mounts");

/**
 * Renders the chrome into a root and wires its parts together.
 */
class ShellMount {
  readonly #root: HTMLElement;
  readonly #options: ShellOptions;
  readonly #ledger: Ledger;
  readonly #ownerDocument: Document;
  readonly #messages: ShellMessages;
  readonly #platform: Platform;
  readonly #lang: string;
  readonly #darkCapable: boolean;
  readonly #appearance: WebAppearanceController | undefined;
  readonly #readOnly: ReadOnlyLock;
  readonly #parts: ShellParts;
  readonly #layout: ShellLayout;
  readonly #palette: PaletteSlot;
  #zoomTarget: ZoomTarget | null = null;
  #shortcutsDialog: { owned: OwnedShellDialog; handle: ShellDialog } | undefined;

  constructor(root: HTMLElement, options: ShellOptions, themes: readonly Theme[], ledger: Ledger) {
    this.#root = root;
    this.#options = options;
    this.#ledger = ledger;
    const ownerDocument = (this.#ownerDocument = root.ownerDocument);
    this.#messages = resolveMessages(options.messages);
    this.#platform = options.platform ?? detectPlatform(globalThis.navigator);
    this.#lang = ShellMount.#languageOf(root, options.host, options.lang);
    this.#prepareRoot(themes[0] ?? "light");

    // The head script set the mode before the first paint; this follows contrast and the menu choice.
    const appearance = (this.#appearance =
      options.host === "web"
        ? WebAppearance.connect({ ownerDocument, themes, options: options.appearance })
        : undefined);
    if (appearance) ledger.defer(() => appearance.destroy());
    this.#darkCapable = themes.includes("dark");
    this.#readOnly = new ReadOnlyLock(
      () => this.#applyReadOnly(),
      () => ledger.isClosed,
    );
    ledger.defer(() => this.#readOnly.cancel());
    this.#parts = this.#createParts();
    this.#layout = this.#createLayout();

    const ResizeObserverClass = globalThis.ResizeObserver;
    const resizeObserver = ResizeObserverClass
      ? new ResizeObserverClass(() => this.#layout.update())
      : undefined;
    resizeObserver?.observe(root);
    // The label widens once the web font has loaded; the top row decides again then. The legal line
    // may wrap onto a second line then, which lifts everything stacked above it.
    const { primary, legal, legend, tooltip } = this.#parts;
    if (primary) resizeObserver?.observe(primary.element);
    if (legal) resizeObserver?.observe(legal.element);
    ledger.defer(() => resizeObserver?.disconnect());
    this.#palette = new PaletteSlot({
      tooltip,
      resizeObserver,
      focusCanvas: () => this.#focusCanvas(),
      onChange: () => this.#layout.update(),
    });

    legend?.start(options.legend?.open ?? false);
    this.#layout.update();
    this.#listenToKeys();
    ledger.defer(() => this.#palette.unregister());
    // Registered after the mount's elements, so it runs before their removal; it moves no focus.
    ledger.defer(() => this.#shortcutsDialog?.owned.discard());
  }

  static #nextMountIndex(): number {
    const scope = globalThis as unknown as Record<symbol, number | undefined>;
    const index = (scope[MOUNT_COUNTER] ?? 0) + 1;
    scope[MOUNT_COUNTER] = index;
    return index;
  }

  // In a foreign page the closest [lang] is the page's language, not the tool's (guide §2).
  static #languageOf(
    root: HTMLElement,
    host: ShellOptions["host"],
    requested: string | undefined,
  ): string {
    if (requested) return requested;
    const declared =
      host === "embedded"
        ? root.getAttribute("lang")
        : root.closest("[lang]")?.getAttribute("lang");
    return declared || "en";
  }

  /** The contrast of the host page around an embedded root: the nearest mode carrier above it. */
  static #hostKontrast(root: HTMLElement): "hoch" | null {
    const carrier = root.parentElement?.closest("[data-cd-theme], [data-cd-kontrast]");
    return carrier?.getAttribute("data-cd-kontrast") === "hoch" ? "hoch" : null;
  }

  #setState(name: string, value: string | null): void {
    if (!this.#ledger.isClosed) this.#ledger.attribute(this.#root, name, value);
  }

  #prepareRoot(theme: Theme): void {
    const root = this.#root;
    const ledger = this.#ledger;
    ledger.addClass(root, "cd-shell");
    ledger.attribute(root, "data-cd-shell-host", this.#options.host);
    ledger.attribute(root, "data-palette", "top");
    if (this.#options.host === "embedded") {
      ledger.attribute(root, "lang", this.#lang);
      this.#carryOwnMode(theme);
    } else {
      ledger.addClass(this.#ownerDocument.documentElement, "cd-shell-document");
    }
  }

  /**
   * An embedded root carries its own mode (guide §13.3): the token CSS resolves the roles on the
   * nearest `[data-cd-theme]`, so without it a light-only modeler would inherit a dark host page and
   * be half-dark against its light-drawn diagram. The root's own `data-cd-theme` would also drop the
   * host's high contrast, so `data-cd-kontrast` is mirrored from the host for as long as it lives.
   */
  #carryOwnMode(theme: Theme): void {
    const root = this.#root;
    const ledger = this.#ledger;
    ledger.attribute(root, "data-cd-theme", theme);
    const mirror = (): void => {
      if (ledger.isClosed) return;
      const kontrast = ShellMount.#hostKontrast(root);
      if (root.getAttribute("data-cd-kontrast") !== kontrast)
        ledger.attribute(root, "data-cd-kontrast", kontrast);
    };
    mirror();
    const MutationObserverClass = globalThis.MutationObserver;
    if (!MutationObserverClass) return;
    const observer = new MutationObserverClass(mirror);
    observer.observe(root.ownerDocument.documentElement, {
      attributes: true,
      attributeFilter: ["data-cd-theme", "data-cd-kontrast"],
      subtree: true,
    });
    ledger.defer(() => observer.disconnect());
  }

  #createParts(): ShellParts {
    return new ShellParts({
      root: this.#root,
      options: this.#options,
      ledger: this.#ledger,
      index: ShellMount.#nextMountIndex(),
      messages: this.#messages,
      platform: this.#platform,
      lang: this.#lang,
      appearance: this.#appearance,
      darkCapable: this.#darkCapable,
      setState: (name, value) => this.#setState(name, value),
      isReadOnly: () => this.#readOnly.locked,
      focusCanvas: () => this.#focusCanvas(),
      focusCanvasOrTrigger: () => this.#focusCanvasOrTrigger(),
      setEmptyStateShown: (shown) => this.#setEmptyStateShown(shown),
      placeHint: () => this.#layout.placeHint(),
      updateBottomRow: () => this.#layout.updateBottomRow(),
      toast: (request) => this.#showToast(request),
    });
  }

  #createLayout(): ShellLayout {
    return new ShellLayout({
      root: this.#root,
      host: this.#options.host,
      ledger: this.#ledger,
      menuTrigger: this.#parts.menu.trigger,
      zoomPanel: this.#parts.zoomPanel,
      primary: this.#parts.primary,
      pill: this.#parts.pill,
      legend: this.#parts.legend,
      inspector: this.#parts.inspector,
      hint: this.#parts.hint,
      legal: this.#parts.legal,
      toaster: this.#parts.toaster,
      paletteElement: () => this.#palette.element,
      setState: (name, value) => this.#setState(name, value),
    });
  }

  #listenToKeys(): void {
    const { host } = this.#options;
    const root = this.#root;
    const ownerDocument = this.#ownerDocument;
    const menu = this.#parts.menu;
    const keyScope = this.#options.keyScope ?? (host === "embedded" ? "root" : "document");
    const keyTarget: HTMLElement | Document = keyScope === "root" ? root : ownerDocument;
    const shellKeys = new ShellKeys(ownerDocument);
    const onKeydown = shellKeys.keyListener({
      host,
      dialogScope: keyTarget,
      menuOpen: () => menu.isOpen(),
      startScreen: () => this.#parts.emptyState?.isShown() ?? false,
      closeMenu: () => {
        const active = ownerDocument.activeElement;
        menu.close({ restoreFocus: active === menu.trigger || menu.dropdown.contains(active) });
        shellKeys.stopEscapeKeyup();
      },
      hideTooltip: () => this.#parts.tooltip.hide(),
      // Behind the start screen the keys reach the browser instead: there is no diagram to zoom.
      run: (key) => {
        if (!this.#parts.emptyState?.isShown()) this.#parts.zoomPanel.run(key);
      },
    });
    keyTarget.addEventListener("keydown", onKeydown as EventListener);
    this.#ledger.defer(() => keyTarget.removeEventListener("keydown", onKeydown as EventListener));
    const onChromeEscape = shellKeys.chromeEscapeListener(
      (node) =>
        node !== root &&
        !this.#parts.canvas.contains(node) &&
        !(this.#palette.element?.contains(node) ?? false),
    );
    root.addEventListener("keydown", onChromeEscape, true);
    this.#ledger.defer(() => root.removeEventListener("keydown", onChromeEscape, true));
  }

  /**
   * The focus target when the element holding it goes away: on the start screen its "New
   * diagram", else the canvas, else the menu trigger. A target that cannot take the focus (inert,
   * hidden behind the start screen) is passed over, so the focus never falls to `<body>` unseen.
   */
  #focusCanvasOrTrigger(): void {
    const ownerDocument = this.#ownerDocument;
    const emptyState = this.#parts.emptyState;
    const took = (target: HTMLElement | SVGElement | null | undefined): boolean => {
      target?.focus({ preventScroll: true });
      return target !== null && target !== undefined && ownerDocument.activeElement === target;
    };
    if (emptyState?.isShown()) {
      emptyState.focus();
      if (emptyState.element.contains(ownerDocument.activeElement)) return;
    }
    if (took(this.#parts.canvas.querySelector<HTMLElement | SVGElement>("svg[tabindex]"))) return;
    if (!this.#parts.menu.trigger.hidden) took(this.#parts.menu.trigger);
  }

  /** Where the focus goes when the island holding it hides. */
  #moveFocusOutOf(island: HTMLElement): void {
    if (island.contains(this.#ownerDocument.activeElement)) this.#focusCanvasOrTrigger();
  }

  /**
   * After a pointer click on chrome that acts on the canvas (guide §5.8): the renderers act on keys
   * only while their canvas has the focus, so Delete or the arrows would otherwise go to the
   * clicked button. Only the adapter's zoom target can focus the canvas; without it the focus stays
   * where the click put it. True when the focus is on the canvas now.
   */
  #focusCanvas(): boolean {
    if (this.#ledger.isClosed || !this.#zoomTarget?.focus) return false;
    this.#zoomTarget.focus();
    return this.#parts.canvas.contains(this.#ownerDocument.activeElement);
  }

  #showToast(request: ToastRequest): ToastHandle {
    return this.#ledger.isClosed || !this.#parts.toaster
      ? INERT_TOAST
      : this.#parts.toaster.show(request);
  }

  #setEmptyStateShown(shown: boolean): void {
    const emptyState = this.#parts.emptyState;
    if (this.#ledger.isClosed || !emptyState || emptyState.isShown() === shown) return;
    const active = this.#ownerDocument.activeElement;
    const hadFocus = this.#parts.cardFocus.held();
    // The work chrome and the canvas are about to hide: a focus there would fall to <body>. The
    // legal line and the toasts stay.
    const workHadFocus =
      shown &&
      active !== null &&
      this.#root.contains(active) &&
      ![emptyState.element, this.#parts.legal?.element, this.#parts.toaster?.element].some((kept) =>
        kept?.contains(active),
      );
    emptyState.setShown(shown);
    this.#setState("data-empty-state", shown ? "shown" : null);
    // Nothing behind the card takes a click or the Tab (guide §8: nothing else competes).
    this.#ledger.attribute(this.#parts.canvas, "inert", shown ? "" : null);
    if (shown) {
      this.#parts.menu.close();
      this.#parts.popover?.close();
      this.#parts.tooltip.hide();
      if (workHadFocus) emptyState.focus();
    } else if (hadFocus) {
      this.#focusCanvasOrTrigger();
    }
    this.#layout.update();
  }

  #applyReadOnly(): void {
    this.#setState("data-readonly", this.#readOnly.shown ? "" : null);
    this.#palette.setReadOnly(this.#readOnly.state());
    this.#parts.menu.refresh();
  }

  #showShortcutsDialog(groups: readonly ShortcutGroup[]): ShellDialog {
    if (this.#ledger.isClosed) return CLOSED_DIALOG;
    if (this.#shortcutsDialog?.owned.isOpen()) return this.#shortcutsDialog.handle;
    const menu = this.#parts.menu;
    if (menu.isOpen()) {
      const active = this.#ownerDocument.activeElement;
      menu.close({ restoreFocus: active === menu.trigger || menu.dropdown.contains(active) });
    }
    this.#parts.tooltip.hide();
    const messages = this.#messages;
    const owned = new ShellShortcutsDialog(
      withChromeShortcuts(groups, { platform: this.#platform, lang: this.#lang, messages }),
      messages,
    ).open({ container: this.#root, focusFallback: () => this.#focusCanvasOrTrigger() });
    this.#shortcutsDialog = {
      owned,
      handle: { isOpen: () => owned.isOpen(), close: () => owned.close() },
    };
    return this.#shortcutsDialog.handle;
  }

  #registerPalette(registration: PaletteRegistration): () => void {
    if (this.#ledger.isClosed) return () => {};
    return this.#palette.register(registration, this.#readOnly.state());
  }

  #setProblems(summary: ProblemSummary): void {
    const pill = this.#parts.pill;
    const popover = this.#parts.popover;
    if (this.#ledger.isClosed || !pill) return;
    const listHadFocus = popover?.element.contains(this.#ownerDocument.activeElement) ?? false;
    pill.set(summary);
    this.#setState("data-problems", pill.isShown() ? "shown" : null);
    popover?.setItems(summary.items ?? []);
    if (!pill.isShown() && popover?.isOpen()) {
      popover.close();
      // The pill went with the list, so the focus cannot return to it.
      if (listHadFocus) this.#focusCanvasOrTrigger();
    }
    this.#layout.updateBottomRow();
    this.#layout.placeHint();
  }

  #setEmptyHint(visible: boolean): void {
    const hint = this.#parts.hint;
    if (this.#ledger.isClosed || !hint) return;
    if (visible !== hint.isShown()) {
      const hadFocus = this.#parts.hintFocus.held();
      if (hadFocus && !visible) this.#focusCanvasOrTrigger();
    }
    hint.setShown(visible);
    this.#layout.placeHint();
  }

  /** The handle `mountShell` returns: every change does nothing once it is destroyed. */
  handle(): ShellHandle {
    const ledger = this.#ledger;
    const handles = new PartHandles(ledger);
    return {
      root: this.#root,
      canvas: this.#parts.canvas,
      host: this.#options.host,
      lang: this.#lang,
      platform: this.#platform,
      messages: this.#messages,
      menu: handles.menu(this.#parts.menu),
      tooltip: handles.tooltip(this.#parts.tooltip),
      legend: handles.legend(this.#parts.legend),
      inspector: handles.inspector(this.#parts.inspector, (element) =>
        this.#moveFocusOutOf(element),
      ),
      primary: handles.primary(this.#parts.primary),
      appearance: handles.appearance(this.#darkCapable ? this.#appearance : undefined, () =>
        this.#parts.menu.refresh(),
      ),
      setZoomTarget: (target: ZoomTarget | null) => {
        if (ledger.isClosed) return;
        this.#zoomTarget = target;
        this.#parts.zoomPanel.setTarget(target);
      },
      fitInsets: () => this.#layout.fitInsets(),
      registerPalette: (registration) => this.#registerPalette(registration),
      setProblems: (summary) => this.#setProblems(summary),
      setStatus: (next, statusOptions) => {
        if (!ledger.isClosed) this.#parts.status.set(next, statusOptions?.delayMs ?? 0);
      },
      setEmptyHint: (visible) => this.#setEmptyHint(visible),
      setReadOnly: (next, readOnlyOptions) => {
        if (!ledger.isClosed) this.#readOnly.set(next, readOnlyOptions?.delayMs ?? 0);
      },
      isReadOnly: () => this.#readOnly.locked,
      setEmptyState: (shown) => this.#setEmptyStateShown(shown),
      isEmptyStateShown: () => this.#parts.emptyState?.isShown() ?? false,
      toast: (request) => this.#showToast(request),
      showShortcutsDialog: (groups) => this.#showShortcutsDialog(groups),
      destroy: () => ledger.close(),
    };
  }
}

const DEFAULT_THEMES: readonly Theme[] = ["light"];

/** What `toast()` returns where no toast shows (the IDE and embedded hosts, after `destroy`). */
const INERT_TOAST: ToastHandle = Object.freeze({ dismiss() {} });

/** What `showShortcutsDialog()` returns after `destroy`. */
const CLOSED_DIALOG: ShellDialog = Object.freeze({ isOpen: () => false, close() {} });

/**
 * Turns `root` into the shell (`.cd-shell`, container `cd-shell`) and renders the chrome in the
 * DOM order of guide §5.14: menu trigger, primary action (web), canvas slot, status box,
 * empty-file hint, empty state (web), inspector, problems pill, legend, legal line (web), zoom
 * panel, then the layer for dropdown, tooltip, problems popover and drop zone, and last the toast
 * stack (web). Installs the one `keydown` listener (see `ShellOptions.keyScope`), one in the
 * capture phase on the root for an Escape aimed at the chrome, and the root `ResizeObserver`.
 *
 * `root` must get its size from outside (`container-type: size`): `height: 100%` in an own
 * document, an explicitly sized element in a foreign page. When rendering throws (a modeler's
 * `legend.render`), everything added so far is removed again before the error propagates.
 */
export function mountShell(root: HTMLElement, options: ShellOptions): ShellHandle {
  const themes = options.themes ?? DEFAULT_THEMES;
  if (themes.length === 0)
    throw new Error("@miragon/modeler-shell: mountShell needs at least one theme");
  const ledger = new Ledger();
  try {
    return new ShellMount(root, options, themes, ledger).handle();
  } catch (error) {
    ledger.close();
    throw error;
  }
}

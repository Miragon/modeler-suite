import { KeyPress, isTextField, type ChromeKey, type ShellHost } from "../core/index.js";

export interface KeyListenerContext {
  host: ShellHost;
  /** Where dialogs and popovers count: the document in an own document, else the shell root. */
  dialogScope: ParentNode;
  menuOpen(): boolean;
  /** The web app's start screen shows: the zoom keys belong to the browser (`KeyContext.startScreen`). */
  startScreen?: (() => boolean) | undefined;
  closeMenu(): void;
  hideTooltip(): void;
  run(key: ChromeKey): void;
}

/**
 * The chrome's key listeners and the open dialogs they respect.
 */
export class ShellKeys {
  constructor(private readonly ownerDocument: Document) {}

  // A dialog a modeler hides through CSS (a class with display: none) is closed as well.
  static #isShown(element: Element): boolean {
    if (element.localName === "dialog" && !element.hasAttribute("open")) return false;
    if (element.closest("[hidden]")) return false;
    return (
      typeof element.checkVisibility !== "function" ||
      element.checkVisibility({ visibilityProperty: true })
    );
  }

  static #isModal(element: Element): boolean {
    if (element.getAttribute("aria-modal") === "true") return true;
    try {
      return element.matches(":modal");
    } catch {
      return false;
    }
  }

  static #openDialogs(scope: ParentNode): Element[] {
    return [...scope.querySelectorAll('[role="dialog"], [role="alertdialog"], dialog')].filter(
      ShellKeys.#isShown,
    );
  }

  /** A shown modal dialog in `scope`, by the keys' own test (the drop zone forbids drops meanwhile). */
  static isModalOpen(scope: ParentNode): boolean {
    return ShellKeys.#openDialogs(scope).some(ShellKeys.#isModal);
  }

  /**
   * Keeps the `keyup` of an Escape that is the chrome's (one a layer took: the menu, a popover, a
   * dialog; one aimed at the chrome) from the page: diagram-js's dragging cancels the drag a tool
   * armed from the palette waits with on any Escape `keyup` on the document, whatever its target
   * (guide §5.4). The next press of Escape lets its own `keyup` through, in case the window lost the
   * focus before this press was released.
   */
  stopEscapeKeyup(): void {
    const ownerDocument = this.ownerDocument;
    const onKeyup = (event: KeyboardEvent): void => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      release();
    };
    const onKeydown = (event: KeyboardEvent): void => {
      if (event.key === "Escape" && !event.repeat) release();
    };
    function release(): void {
      ownerDocument.removeEventListener("keyup", onKeyup, true);
      ownerDocument.removeEventListener("keydown", onKeydown, true);
    }
    ownerDocument.addEventListener("keyup", onKeyup, true);
    ownerDocument.addEventListener("keydown", onKeydown, true);
  }

  static #isNode(target: EventTarget | null): target is Node {
    return typeof (target as Partial<Node> | null)?.nodeType === "number";
  }

  /**
   * An Escape pressed in an open dialog or popover, or while a modal one makes the page behind it
   * inert, is that layer's and never the canvas's (guide §5.4), also when a field in it takes the
   * key. A modeler's own dialog ("Map title…") leaves Escape to the browser, so the shell keeps its
   * `keyup` from the page for it.
   */
  static #isLayerEscape(event: KeyboardEvent, dialogs: readonly Element[]): boolean {
    if (event.key !== "Escape") return false;
    const target = event.target;
    return dialogs.some(
      (dialog) =>
        ShellKeys.#isModal(dialog) || (ShellKeys.#isNode(target) && dialog.contains(target)),
    );
  }

  /**
   * Only an Escape on the canvas or in the palette puts down a tool the palette armed, as canvas keys
   * act only on the focused canvas: one aimed at the rest of the shell root (the menu trigger, the
   * zoom panel, the problems pill, a modeler's popover there) is never the canvas's, also when it
   * closes nothing. The target alone decides, so this listens in the capture phase on the root, where
   * a part of the chrome that stops the key on its way up cannot keep it from the shell.
   */
  chromeEscapeListener(isChrome: (node: Node) => boolean): (event: KeyboardEvent) => void {
    return (event) => {
      if (event.key === "Escape" && ShellKeys.#isNode(event.target) && isChrome(event.target)) {
        this.stopEscapeKeyup();
      }
    };
  }

  /** The shell's one `keydown` listener (bubble phase): applies `KeyPress.decide` (guide §5.8, §13.5). */
  keyListener(context: KeyListenerContext): (event: KeyboardEvent) => void {
    return (event) => {
      if (event.key === "Escape") context.hideTooltip();
      const dialogs = ShellKeys.#openDialogs(context.dialogScope);
      if (ShellKeys.#isLayerEscape(event, dialogs)) this.stopEscapeKeyup();
      const decision = KeyPress.of(event).decide({
        host: context.host,
        inTextField: isTextField(event.target),
        menuOpen: context.menuOpen(),
        dialogOpen: dialogs.length > 0,
        modalOpen: dialogs.some(ShellKeys.#isModal),
        defaultPrevented: event.defaultPrevented,
        startScreen: context.startScreen?.() ?? false,
      });
      if (decision.preventDefault) event.preventDefault();
      if (decision.stopPropagation) event.stopPropagation();
      if (decision.action === "closeMenu") context.closeMenu();
      else if (decision.action) context.run(decision.action);
    };
  }
}

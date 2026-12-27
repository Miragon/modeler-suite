import { expect } from "vitest";
import { userEvent } from "vitest/browser";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type { Element } from "diagram-js/lib/model/Types";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import {
  createCollaborativeModeler,
  isVcShape,
  type CollaborativeValueChainModeler,
  type VcShape,
} from "../../../src/index.js";

/** A way a host hides a diagram it keeps, and how it shows it again. */
export interface HostHiding {
  readonly how: string;
  hide(host: HTMLElement): void;
  show(host: HTMLElement): void;
}

/**
 * The ways a host hides a diagram it keeps. The browser moves the focus off the hidden control only
 * at its next rendering update, so each case presses its keys at the still-focused control first.
 */
export const HOST_HIDINGS: readonly HostHiding[] = Object.freeze([
  {
    how: "made it inert",
    hide: (host: HTMLElement) => (host.inert = true),
    show: (host: HTMLElement) => (host.inert = false),
  },
  {
    how: "hid it with display: none",
    hide: (host: HTMLElement) => (host.style.display = "none"),
    show: (host: HTMLElement) => host.style.removeProperty("display"),
  },
  {
    how: "hid it with visibility: hidden",
    hide: (host: HTMLElement) => host.style.setProperty("visibility", "hidden"),
    show: (host: HTMLElement) => host.style.removeProperty("visibility"),
  },
]);

/**
 * The Porter example mounted without the shell in a host a case hides (`wrapper`), with the keys
 * that reach the window while it is mounted.
 */
export class HidingHost {
  readonly #keysAtWindow: string[] = [];
  readonly #countKeyAtWindow = (event: KeyboardEvent): void => {
    this.#keysAtWindow.push(event.key);
  };

  private constructor(
    readonly wrapper: HTMLElement,
    readonly modeler: CollaborativeValueChainModeler,
  ) {
    window.addEventListener("keydown", this.#countKeyAtWindow);
  }

  static async mount(): Promise<HidingHost> {
    await HidingHost.#focusTheFrame();
    const wrapper = document.createElement("div");
    wrapper.style.cssText = "width:1000px;height:600px;position:absolute;left:0;top:0";
    const host = document.createElement("div");
    host.style.cssText = "width:100%;height:100%";
    wrapper.append(host);
    document.body.append(wrapper);
    const modeler = createCollaborativeModeler();
    modeler.attachTo(host);
    await modeler.importText(valueChainNotation.exampleText);
    return new HidingHost(wrapper, modeler);
  }

  destroy(): void {
    window.removeEventListener("keydown", this.#countKeyAtWindow);
    this.modeler.destroy();
    this.wrapper.remove();
  }

  shapes(): VcShape[] {
    return this.modeler.diagram
      .get<ElementRegistry>("elementRegistry")
      .filter((element) => isVcShape(element)) as VcShape[];
  }

  shape(id: string): VcShape {
    return this.modeler.diagram
      .get<ElementRegistry>("elementRegistry")
      .get(id) as unknown as VcShape;
  }

  pressKey(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
    const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
    target.dispatchEvent(event);
    return event;
  }

  /** Each key reaches the page untouched: not prevented and on to the window. */
  expectLeftToPage(target: EventTarget, keys: readonly KeyboardEventInit[]): void {
    for (const init of keys) {
      const before = this.#keysAtWindow.length;
      expect(this.pressKey(target, init).defaultPrevented, init.key).toBe(false);
      expect(this.#keysAtWindow.length, `${init.key} at the window`).toBe(before + 1);
    }
  }

  /** Opens a popup menu of the context pad's and selects its entry at `index`, as arrow keys do. */
  async openPopupMenu(
    target: Element | Element[],
    provider: string,
    index: number,
  ): Promise<HTMLElement> {
    this.modeler.diagram
      .get<{ open(target: unknown, id: string, position: { x: number; y: number }): void }>(
        "popupMenu",
      )
      .open(target, provider, { x: 100, y: 100 });
    const focused = document.activeElement as HTMLElement;
    expect(focused.closest(".djs-popup")).not.toBeNull();
    // The menu selects its first entry once more after the first paint, as a user sees it.
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve)));
    for (let entry = 0; entry < index; entry++) {
      this.pressKey(focused, { key: "ArrowDown" });
      // The menu renders its new selection a microtask later, and Enter picks the rendered one.
      await Promise.resolve();
    }
    return focused;
  }

  popupMenuIsOpen(): boolean {
    return this.modeler.diagram.get<{ isOpen(): boolean }>("popupMenu").isOpen();
  }

  /**
   * diagram-js-direct-editing moves the focus into its box only inside a frame that has the focus,
   * as it has for a user who opened the editor.
   */
  static async #focusTheFrame(): Promise<void> {
    const target = document.createElement("div");
    target.style.width = "16px";
    target.style.height = "16px";
    document.body.append(target);
    await userEvent.click(target);
    target.remove();
    expect(document.hasFocus()).toBe(true);
  }
}

import { Modeler } from "../../../src/index.js";

const MAP = `title Menu
component Kettle [0.43, 0.35]
component Power [0.1, 0.71]
Kettle -> Power`;

export interface MenuHost {
  readonly modeler: Modeler;
  readonly root: HTMLElement;
  readonly trigger: HTMLButtonElement;
}

/**
 * Stand-ins for the chrome root of the modeler shell, each a sized query container with a menu
 * trigger over a map, and the dialogs and popovers a test opens on them, destroyed together.
 */
export class MenuHosts {
  readonly #hosts: MenuHost[] = [];
  readonly #handles: Array<{ destroy(): void }> = [];

  async mount(): Promise<MenuHost> {
    const root = document.createElement("div");
    root.style.cssText = "position:relative;width:1024px;height:768px;container-type:size";
    document.body.appendChild(root);
    const trigger = document.createElement("button");
    trigger.textContent = "Menu";
    root.appendChild(trigger);
    const canvas = document.createElement("div");
    canvas.style.cssText = "position:absolute;inset:0";
    root.appendChild(canvas);
    const modeler = new Modeler({ container: canvas });
    const host = { modeler, root, trigger };
    this.#hosts.push(host);
    await modeler.importDSL(MAP);
    return host;
  }

  keep<T extends { destroy(): void }>(handle: T): T {
    this.#handles.push(handle);
    return handle;
  }

  destroyAll(): void {
    for (const handle of this.#handles.splice(0)) handle.destroy();
    for (const { modeler, root } of this.#hosts.splice(0)) {
      modeler.destroy();
      root.remove();
    }
  }
}

export function chromeOf(target: { root: HTMLElement; trigger: HTMLElement }) {
  return { root: target.root, menu: { trigger: target.trigger }, messages: { close: "Close" } };
}

export function popoverPanel(target: { root: HTMLElement }, className: string): HTMLElement {
  const panel = target.root.querySelector<HTMLElement>(`.${className}`);
  if (!panel) throw new Error(`no ${className}`);
  return panel;
}

export function pressEscape(element: Element): void {
  element.dispatchEvent(
    new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true }),
  );
}

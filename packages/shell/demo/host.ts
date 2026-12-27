import "../fixtures/tokens/cd-tokens.generated.css";
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import "../src/shell.css";
import "./host.css";

import { openShellDialog, type ShellDialog } from "../src/index.js";

/**
 * A page of an embedding host that mounts no shell (`/host.html`): the modeler's container is a
 * box at a place of the page's choosing, and the shell's dialog opens in it with `openShellDialog`
 * alone. The e2e specs move the box and the page around it; `window.__hostDemo` is their handle.
 */
const container = document.getElementById("modeler");
const opener = document.getElementById("open");
if (!container || !opener) throw new Error("host demo: #modeler or #open is missing");

class HostDemo {
  readonly ready = true;
  #dialog: ShellDialog | undefined;

  constructor(private readonly dialogContainer: HTMLElement) {}

  open(): ShellDialog {
    this.#dialog = openShellDialog({
      container: this.dialogContainer,
      title: "Host dialog",
      render(body) {
        body.style.height = "240px";
        body.append("A dialog of the shell in a page that mounts no shell.");
      },
    });
    return this.#dialog;
  }

  close(): void {
    this.#dialog?.close();
  }
}

const hostDemo = new HostDemo(container);

opener.addEventListener("click", () => hostDemo.open());

declare global {
  interface Window {
    __hostDemo?: typeof hostDemo;
  }
}
window.__hostDemo = hostDemo;

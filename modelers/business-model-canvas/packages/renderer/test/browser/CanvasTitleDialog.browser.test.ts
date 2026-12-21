import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import { parse } from "yaml";
import {
  createCollaborativeModeler,
  openCanvasTitleDialog,
  type CanvasModeling,
  type CollaborativeDiagram,
  type ChromeDialogOptions,
} from "../../src/index.js";
import orders from "./fixtures/orders.bmc?raw";

let modeler: CollaborativeDiagram;
let host: HTMLElement;

beforeEach(async () => {
  modeler = createCollaborativeModeler();
  host = attachedHost();
  modeler.attachTo(host);
  await modeler.importText(orders);
});

afterEach(() => {
  modeler.destroy();
  host.parentElement?.remove();
});

const service = <T>(name: string): T => modeler.diagram.get<T>(name);
/** Dialogs opened into the test's host, with the body of the last one. */
function chrome() {
  const opened: { body?: HTMLElement } = {};
  return {
    opened,
    container: host,
    openDialog(options: ChromeDialogOptions) {
      const body = document.createElement("div");
      host.append(body);
      options.render(body);
      opened.body = body;
      return { isOpen: () => body.isConnected, close: () => body.remove() };
    },
  };
}

describe("the title dialog", () => {
  it("Canvas title writes the title in one undo step", () => {
    const dialogChrome = chrome();
    openCanvasTitleDialog(dialogChrome, service<CanvasModeling>("canvasModeling"));
    const inputs = dialogChrome.opened.body!.querySelectorAll("input");
    expect(inputs).toHaveLength(1);
    inputs[0]!.value = "Webshop";
    dialogChrome.opened.body!.querySelector("form")!.requestSubmit();
    expect(parse(modeler.exportText()).canvas).toEqual({ title: "Webshop" });
    service<CommandStack>("commandStack").undo();
    expect(modeler.exportText()).toBe(orders);
  });
});

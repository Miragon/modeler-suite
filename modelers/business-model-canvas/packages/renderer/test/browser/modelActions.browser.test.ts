import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import {
  canvasModelActions,
  createCollaborativeModeler,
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

describe("an open title dialog", () => {
  it("closes when a text comes in from outside, so its Apply cannot put back older values", async () => {
    const dialogChrome = chrome();
    const { opened } = dialogChrome;
    const actions = canvasModelActions(modeler.diagram, () => dialogChrome);
    actions.showCanvasTitle();
    expect(opened.body!.isConnected).toBe(true);
    await modeler.importText(orders.replace("title: Orders", "title: Orders 2"));
    expect(opened.body!.isConnected).toBe(false);
  });
});

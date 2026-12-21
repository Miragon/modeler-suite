import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { attachedHost } from "@miragon/modeler-api/conformance";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import {
  TAPE_COLORS,
  BusinessModelCanvas,
  colorName,
  type Sticky,
} from "@miragon/business-model-canvas-schema-model";
import { parseText } from "@miragon/business-model-canvas-dsl";
import {
  createCollaborativeModeler,
  type CollaborativeDiagram,
  type StickyShape,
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
const sticky = (id: string) => service<ElementRegistry>("elementRegistry").get(id) as StickyShape;
const stickyIn = (id: string): Sticky | undefined =>
  BusinessModelCanvas.of(parseText(modeler.exportText()).document).sticky(id)?.sticky;
const [SKY, PEACH] = TAPE_COLORS.map(colorName) as [string, string];

describe("the colour popup", () => {
  it("gives a sticky a tape colour and takes it away through the colour popup", () => {
    type PopupEntries = Record<string, { action(): void; className?: string }>;
    const popupMenu = service<object>("popupMenu") as {
      _getProviders(providerId: string): unknown[];
      _getEntries(target: unknown, providers: unknown[]): PopupEntries;
    };
    const popup = () => popupMenu._getEntries(sticky("pay"), popupMenu._getProviders("bmc-color"));
    expect(Object.keys(popup())).toEqual(TAPE_COLORS.map((color) => `color-${colorName(color)}`));
    popup()[`color-${PEACH}`]!.action();
    expect(stickyIn("pay")!.color).toBe(PEACH);
    expect(popup()[`color-${PEACH}`]!.className).toBe("bmc-popup-active");
    popup()["color-none"]!.action();
    expect(modeler.exportText()).toBe(orders);
    expect(stickyIn("order")!.color).toBe(SKY);
  });
});

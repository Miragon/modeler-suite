import { afterEach, expect, test } from "vitest";
import {
  Modeler,
  type TtElement,
  type TtModeling,
  type TtReadOnly,
} from "@miragon/team-topologies-renderer";
import { Topology } from "@miragon/team-topologies-schema-model";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

/** The bundled example, as a host reads it from the notation. */
const SAMPLE_DOCUMENT = Topology.parse(teamTopologiesNotation.exampleText).document;

const mounted: Array<{ modeler: Modeler; container: HTMLElement }> = [];

afterEach(() => {
  for (const { modeler, container } of mounted.splice(0)) {
    modeler.destroy();
    container.remove();
  }
});

function mountModeler(): { modeler: Modeler; container: HTMLDivElement } {
  const container = document.createElement("div");
  container.style.width = "900px";
  container.style.height = "640px";
  document.body.appendChild(container);
  const modeler = new Modeler({ container });
  mounted.push({ modeler, container });
  return { modeler, container };
}

interface Services {
  registry: { get(id: string): TtElement | undefined };
  selection: { get(): unknown[]; select(elements: unknown): void };
  rules: { allowed(action: string, context: unknown): unknown };
  canvas: {
    getContainer(): HTMLElement;
    viewbox(box?: unknown): { x: number; y: number; width: number; height: number };
  };
  copyPaste: { copy(elements: unknown[]): void };
  readOnly: TtReadOnly;
  ttModeling: TtModeling;
  eventBus: { on(event: string, callback: (event: unknown) => void): void };
}

function services(modeler: Modeler): Services {
  return {
    registry: modeler.get("elementRegistry"),
    selection: modeler.get("selection"),
    rules: modeler.get("rules"),
    canvas: modeler.get("canvas"),
    copyPaste: modeler.get("copyPaste"),
    readOnly: modeler.get("ttReadOnly"),
    ttModeling: modeler.get("ttModeling"),
    eventBus: modeler.get("eventBus"),
  };
}

// --- the title and unknown fields ---------------------------------------------------

test("renaming the diagram is one undo step", () => {
  const { modeler } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);

  services(modeler).ttModeling.setTitle("Renamed");
  expect(modeler.exportDocument().title).toBe("Renamed");

  modeler.undo();
  expect(modeler.exportDocument().title).toBe(SAMPLE_DOCUMENT.title);
  modeler.redo();
  expect(modeler.exportDocument().title).toBe("Renamed");
});

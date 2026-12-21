import { afterEach, expect, test } from "vitest";
import {
  Modeler,
  type TtElement,
  type TtModeling,
  type TtReadOnly,
} from "@miragon/team-topologies-renderer";
import { type TtDocument, Topology } from "@miragon/team-topologies-schema-model";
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

// --- importDocument ---------------------------------------------------------------

function withId(doc: TtDocument, from: string, to: string): TtDocument {
  return JSON.parse(JSON.stringify(doc).replace(`"id":"${from}"`, `"id":"${to}"`)) as TtDocument;
}

test("a document with colliding ids is rejected before the canvas changes", () => {
  const { modeler } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry } = services(modeler);
  modeler
    .get<{ moveElements(shapes: unknown[], delta: unknown): void }>("modeling")
    .moveElements([registry.get("team_checkout")], { x: 10, y: 0 });
  const before = modeler.exportDocument();

  for (const id of ["team_checkout", "tt-root", "__implicitroot_7", "assoc_ann_fraud_handover"]) {
    expect(() => modeler.importDocument(withId(SAMPLE_DOCUMENT, "flow_main", id)), id).toThrow();
  }

  expect(modeler.exportDocument()).toEqual(before);
  expect(modeler.canUndo()).toBe(true);
});

function withSharedOnEveryNode(doc: TtDocument, value: unknown): TtDocument {
  return { ...doc, nodes: doc.nodes.map((node) => ({ ...node, "x-shared": value })) } as TtDocument;
}

test("a value shared by the nodes is written at each of them, and too much sharing is rejected before the canvas changes", () => {
  const { modeler } = mountModeler();
  const shared = { owner: "ops", tags: ["a", "b"] };
  modeler.importDocument(withSharedOnEveryNode(SAMPLE_DOCUMENT, shared));
  const unshared = JSON.parse(JSON.stringify(withSharedOnEveryNode(SAMPLE_DOCUMENT, shared)));
  expect(Topology.of(modeler.exportDocument()).text()).toBe(Topology.of(unshared).text());

  const { registry } = services(modeler);
  modeler
    .get<{ moveElements(shapes: unknown[], delta: unknown): void }>("modeling")
    .moveElements([registry.get("team_checkout")], { x: 10, y: 0 });
  const before = modeler.exportDocument();
  // Six nodes share it: five copies of 250,000 numbers repeat more than 1,000,000 entries.
  const wide = Array.from({ length: 250_000 }, (_, index) => index);
  const cyclic: Record<string, unknown> = { name: "loop" };
  cyclic.self = cyclic;

  expect(() => modeler.importDocument(withSharedOnEveryNode(SAMPLE_DOCUMENT, wide))).toThrow(
    "Cannot serialize a document whose shared objects and arrays would repeat more than 1000000 entries.",
  );
  expect(() =>
    modeler.importDocument({ ...SAMPLE_DOCUMENT, "x-loop": cyclic } as TtDocument),
  ).toThrow("Cannot serialize a cyclic document.");

  expect(modeler.exportDocument()).toEqual(before);
  expect(modeler.canUndo()).toBe(true);
});

test("an import fires no change on the command stack", () => {
  const { modeler } = mountModeler();
  const changes: unknown[] = [];
  services(modeler).eventBus.on("commandStack.changed", (event) => changes.push(event));

  modeler.importDocument(SAMPLE_DOCUMENT);
  modeler.importDocument(SAMPLE_DOCUMENT);

  expect(changes).toEqual([]);
});

test("an import with fit: false keeps the view", () => {
  const { modeler } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { canvas } = services(modeler);
  canvas.viewbox({ x: -300, y: -200, width: 450, height: 320 });
  const before = canvas.viewbox();

  modeler.importDocument(SAMPLE_DOCUMENT, { fit: false });

  const after = canvas.viewbox();
  expect([after.x, after.y, after.width, after.height]).toEqual([
    before.x,
    before.y,
    before.width,
    before.height,
  ]);
});

test("unknown fields survive import, export, a rename and a copy", () => {
  const { modeler } = mountModeler();
  const foreign = {
    ...SAMPLE_DOCUMENT,
    "x-vendor": { keep: "me" },
    nodes: SAMPLE_DOCUMENT.nodes.map((node) =>
      node.id === "team_checkout" ? { ...node, "x-owner": "team-a" } : node,
    ),
  } as TtDocument;
  modeler.importDocument(foreign);
  const { registry, ttModeling, copyPaste } = services(modeler);

  ttModeling.setTitle("Renamed");
  copyPaste.copy([registry.get("team_checkout")]);
  // The clipboard holds the copied tree by depth: its top level is `0`.
  const descriptor = modeler
    .get<{ get(): Record<number, Array<Record<string, unknown>>> }>("clipboard")
    .get()[0]![0]!;

  const exported = modeler.exportDocument() as unknown as Record<string, unknown>;
  expect(exported["x-vendor"]).toEqual({ keep: "me" });
  const checkout = (exported.nodes as Array<Record<string, unknown>>).find(
    (node) => node.id === "team_checkout",
  )!;
  expect(checkout["x-owner"]).toBe("team-a");
  expect(descriptor.ttForeign).toEqual({ "x-owner": "team-a" });
});

// --- an open label edit across an import ----------------------------------------------

test("an edit open during an import reopens with its text on the same element", async () => {
  const { modeler, container } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry } = services(modeler);
  const labelEditing = modeler.get<{
    activate(element: TtElement): void;
    openEdit(): { elementId: string; value: string } | undefined;
  }>("ttLabelEditing");
  labelEditing.activate(registry.get("team_checkout")!);
  container.querySelector<HTMLTextAreaElement>("textarea.tt-label-editor")!.value = "Typed";

  modeler.importDocument(SAMPLE_DOCUMENT);
  expect(labelEditing.openEdit()).toBeUndefined();
  await new Promise((resolve) => setTimeout(resolve, 10));

  expect(labelEditing.openEdit()).toEqual({ elementId: "team_checkout", value: "Typed" });
  expect(registry.get("team_checkout")!.ttLabel).toBe("Checkout & Payments");
  expect(modeler.canUndo()).toBe(false);
});

import { afterEach, expect, test, vi } from "vitest";
import {
  Modeler,
  READ_ONLY_CHANGED_EVENT,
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

function pressOn(target: EventTarget, key: string, init: KeyboardEventInit = {}): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true, ...init });
  target.dispatchEvent(event);
  return event;
}

// --- the read-only lock (guide §13.5) --------------------------------------------

test("the lock vetoes every edit rule and announces itself", () => {
  const { modeler } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry, rules, readOnly, eventBus } = services(modeler);
  const team = registry.get("team_checkout")!;
  const changes: unknown[] = [];
  eventBus.on(READ_ONLY_CHANGED_EVENT, (event) =>
    changes.push((event as { readOnly: boolean }).readOnly),
  );

  readOnly.setReadOnly(true);

  for (const action of ["elements.move", "shape.resize", "shape.create", "elements.delete"]) {
    expect(rules.allowed(action, { shapes: [team], shape: team }), action).toBe(false);
  }
  readOnly.setReadOnly(false);
  expect(rules.allowed("shape.resize", { shape: team })).toBe(true);
  expect(changes).toEqual([true, false]);
});

test("a lock with delayMs vetoes at once and announces its marks once the delay has passed (#484)", () => {
  const { modeler, container } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry, rules, readOnly, eventBus } = services(modeler);
  const team = registry.get("team_checkout")!;
  const changes: unknown[] = [];
  eventBus.on(READ_ONLY_CHANGED_EVENT, (event) => {
    const { readOnly: locked, shown } = event as { readOnly: boolean; shown: boolean };
    changes.push({ readOnly: locked, shown });
  });
  vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
  try {
    readOnly.setReadOnly(true, { delayMs: 800 });
    expect(rules.allowed("shape.resize", { shape: team })).toBe(false);
    readOnly.setReadOnly(true);
    vi.advanceTimersByTime(799);
    expect(changes).toEqual([{ readOnly: true, shown: false }]);
    vi.advanceTimersByTime(1);
    expect(changes).toEqual([
      { readOnly: true, shown: false },
      { readOnly: true, shown: true },
    ]);

    readOnly.setReadOnly(false);
    changes.length = 0;
    readOnly.setReadOnly(true, { delayMs: 800 });
    mounted.splice(0);
    modeler.destroy();
    container.remove();
    vi.advanceTimersByTime(800);
    expect(changes).toEqual([{ readOnly: true, shown: false }]);
    expect(readOnly.isReadOnlyShown()).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});

test("under the lock the keyboard only reads: select all and copy, no delete, paste or nudge", () => {
  const { modeler, container } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry, selection, readOnly } = services(modeler);
  const before = modeler.exportDocument();
  readOnly.setReadOnly(true);
  const svg = container.querySelector<SVGSVGElement>(".djs-container > svg")!;
  svg.focus();

  expect(pressOn(svg, "a", { ctrlKey: true }).defaultPrevented).toBe(true);
  expect(selection.get().length).toBeGreaterThan(5);
  expect(pressOn(svg, "c", { metaKey: true }).defaultPrevented).toBe(true);

  for (const [key, init] of [
    ["Delete", {}],
    ["Backspace", {}],
    ["ArrowRight", {}],
    ["v", { ctrlKey: true }],
    ["z", { ctrlKey: true }],
  ] as const) {
    expect(pressOn(svg, key, init).defaultPrevented, key).toBe(false);
  }
  expect(registry.get("team_checkout")).toBeDefined();
  expect(modeler.exportDocument()).toEqual(before);
});

test("under the lock no context pad and no label editor open", () => {
  const { modeler, container } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry, selection, readOnly } = services(modeler);
  const team = registry.get("team_checkout")!;
  selection.select(team);
  expect(container.querySelectorAll(".djs-context-pad .entry").length).toBeGreaterThan(0);

  readOnly.setReadOnly(true);
  expect(container.querySelector(".djs-context-pad.open")).toBeNull();
  selection.select(null);
  selection.select(team);
  expect(container.querySelectorAll(".djs-context-pad .entry")).toHaveLength(0);

  modeler.get<{ activate(element: TtElement): void }>("ttLabelEditing").activate(team);
  expect(container.querySelector("textarea.tt-label-editor")).toBeNull();
});

test("the lock closes a label editor that is open, without committing it", () => {
  const { modeler, container } = mountModeler();
  modeler.importDocument(SAMPLE_DOCUMENT);
  const { registry, readOnly } = services(modeler);
  modeler
    .get<{ activate(element: TtElement): void }>("ttLabelEditing")
    .activate(registry.get("team_checkout")!);
  container.querySelector<HTMLTextAreaElement>("textarea.tt-label-editor")!.value = "Typed";

  readOnly.setReadOnly(true);

  expect(container.querySelector("textarea.tt-label-editor")).toBeNull();
  expect(registry.get("team_checkout")!.ttLabel).toBe("Checkout & Payments");
});

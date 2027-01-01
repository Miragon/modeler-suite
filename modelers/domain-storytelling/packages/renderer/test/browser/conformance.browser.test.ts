import "../../src/style/domain-storytelling.css";

import type Canvas from "diagram-js/lib/core/Canvas";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type { Shape } from "diagram-js/lib/model/Types";
import type { Injector, ModuleDeclaration } from "didi";
import type { CollaborativeModeler } from "@miragon/modeler-api";
import {
  attachedHost,
  conformanceCases,
  registerConformance,
  type ConformanceHarness,
  type GestureKind,
  type HeldGesture,
} from "@miragon/modeler-api/conformance";
import { afterEach, describe, expect, it } from "vitest";
import { userEvent } from "vitest/browser";
import {
  createCollaborativeModeler,
  createCollaborativeViewer,
  type CollaborativeDomainStoryModeler,
} from "../../src/index.js";
import {
  centreOf,
  clickOn,
  pressEscape,
  pressOn,
  type ClientPoint,
  type HeldPointer,
} from "./support/pointer.js";
import {
  CANONICAL_TEXTS,
  FOREIGN_MUST_SURVIVE,
  INVALID_TEXTS,
  LEGACY_TEXTS,
  MOVIEGOER,
  minified,
  withDanglingActivity,
  withForeignFields,
} from "./support/stories.js";

/**
 * The @miragon/modeler-api conformance kit against the suite's wrapper of egon-core, with the
 * harness approach of egon-core's own kit binding (`CollaborativeConformance.browser.spec.ts`):
 * every case drives the client through the live editor session's injector, here the wrapper's
 * `diagram`, and the pointer through diagram-js's own event handling. The suite's rule holds: a
 * skip fails its case, and so does an advisory.
 */

/** Kit cases import many documents and wait up to 2 s for some calls. */
const CASE_TIMEOUT_MS = 30_000;

const ROBOT_ICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><rect x="4" y="4" width="16" height="16"/></svg>';

/** The element the label editor of the kit edits in each session: a module of every session. */
class EditedElementProbe {
  readonly edited = new Map<Injector, string>();

  readonly module: ModuleDeclaration = {
    __init__: ["conformanceEditedElementProbe"],
    conformanceEditedElementProbe: [
      "factory",
      [
        "injector",
        "eventBus",
        (injector: Injector, eventBus: EventBus) => {
          eventBus.on(
            "directEditing.activate",
            (event: { active: { element: { id: string } } }) => {
              this.edited.set(injector, event.active.element.id);
            },
          );
          eventBus.on(["directEditing.deactivate", "diagram.destroy"], () => {
            this.edited.delete(injector);
          });
          return {};
        },
      ],
    ],
  };
}

const probes = new WeakMap<CollaborativeModeler, EditedElementProbe>();
const hostOf = new WeakMap<CollaborativeModeler, HTMLElement>();
let frontmost = 0;

/**
 * The kit stacks its hosts at one place, the newest on top: a user's double click lands on the
 * modeler in front, so the one it is aimed at comes to the front first.
 */
function bringToFront(modeler: CollaborativeModeler): void {
  const wrapper = hostOf.get(modeler)?.parentElement;
  if (wrapper) wrapper.style.zIndex = String((frontmost += 1));
}
const mounted: CollaborativeModeler[] = [];
const hosts: HTMLElement[] = [];
// Shared across clients, so every new element differs from the previous one.
let mutationCount = 0;

function story(modeler: CollaborativeModeler): CollaborativeDomainStoryModeler {
  return modeler as CollaborativeDomainStoryModeler;
}

function service<T>(modeler: CollaborativeModeler, name: string): T {
  return story(modeler).diagram.get<T>(name);
}

function addActor(modeler: CollaborativeModeler): void {
  mutationCount += 1;
  const shape = service<ElementFactory>(modeler, "elementFactory").create("shape", {
    type: "domainStory:actorPerson",
    name: `Actor ${mutationCount}`,
  } as Partial<Shape>);
  service<Modeling>(modeler, "modeling").createShape(
    shape,
    { x: 150 + 40 * (mutationCount % 10), y: 650 },
    service<Canvas>(modeler, "canvas").getRootElement() as unknown as Shape,
  );
}

/** Typed the same on every call; the export writes a label verbatim. */
const TYPED_LABEL = "Moviegoer at noon";

function editedElementId(modeler: CollaborativeModeler): string | undefined {
  const probe = probes.get(modeler);
  return probe?.edited.get(service<Injector>(modeler, "injector"));
}

function labelEditorContent(modeler: CollaborativeModeler): HTMLElement | null {
  if (editedElementId(modeler) === undefined) return null;
  return service<{ $textbox: HTMLElement }>(modeler, "directEditing").$textbox.querySelector(
    ".djs-direct-editing-content",
  );
}

/** The way a user does: a double click on the actor, then typing. */
async function openLabelEditor(modeler: CollaborativeModeler): Promise<void> {
  const container = service<Canvas>(modeler, "canvas").getContainer();
  const hit = container.querySelector(`[data-element-id="${MOVIEGOER}"] .djs-hit`);
  if (!hit) throw new Error(`${MOVIEGOER} is not drawn`);
  bringToFront(modeler);
  await userEvent.dblClick(hit, { force: true } as never);
  await expect.poll(() => labelEditorContent(modeler)).not.toBeNull();
  await expect.poll(() => document.activeElement).toBe(labelEditorContent(modeler));
  await userEvent.fill(labelEditorContent(modeler)!, TYPED_LABEL);
}

async function confirmLabelEditor(modeler: CollaborativeModeler): Promise<void> {
  await expect.poll(() => document.activeElement).toBe(labelEditorContent(modeler));
  await userEvent.keyboard("{Enter}");
}

/** Read anew each time, since an import draws a new root. */
function rootGraphicsOf(modeler: CollaborativeModeler): Element {
  return service<ElementRegistry>(modeler, "elementRegistry").getGraphics(
    service<Canvas>(modeler, "canvas").getRootElement(),
  ) as unknown as Element;
}

/** Further than the drag thresholds (MoveCanvas 15 px, Dragging 5 px). */
const STEP_PX = 40;

function shiftedBy(at: ClientPoint, distance: number): ClientPoint {
  return { clientX: at.clientX + distance, clientY: at.clientY + distance };
}

/** Pans and presses the kit has not released; its runs share one page. */
const heldPointers = new Set<HeldPointer>();
let pointerInputHeld = false;

/**
 * Escape first: a release would drop a gesture that still runs onto a story the kit has moved on
 * from, and an armed tool would take the next press of another client.
 */
function letGoOfHeldInput(): void {
  if (pointerInputHeld) {
    pressEscape();
    pointerInputHeld = false;
  }
  heldPointers.forEach((pointer) => pointer.release());
  heldPointers.clear();
}

/** A press on the empty canvas, the way a user pans. */
function startPan(modeler: CollaborativeModeler) {
  let at = centreOf(service<Canvas>(modeler, "canvas").getContainer());
  const pointer = pressOn(rootGraphicsOf(modeler), at);
  heldPointers.add(pointer);
  const moveOneStep = (): void => {
    at = shiftedBy(at, STEP_PX);
    pointer.moveTo(at);
  };
  moveOneStep();
  return {
    move: moveOneStep,
    drop() {
      heldPointers.delete(pointer);
      pointer.release();
      // A browser follows the release with a click on the empty canvas, which spends the trap
      // MoveCanvas set against it; without it the client's next element click would be swallowed.
      rootGraphicsOf(modeler).dispatchEvent(
        new MouseEvent("click", {
          ...at,
          button: 0,
          detail: 1,
          bubbles: true,
          cancelable: true,
          view: window,
        }),
      );
    },
  };
}

/** Clear of the palette, which sits at the top left. */
function freeCanvasPoint(container: Element): ClientPoint {
  const box = container.getBoundingClientRect();
  return { clientX: box.right - 2 * STEP_PX, clientY: box.bottom - 2 * STEP_PX };
}

function requiredElement(within: Element, selector: string): Element {
  const element = within.querySelector(selector);
  if (!element) throw new Error(`${selector} is not drawn`);
  return element;
}

const CREATE_ENTRY = '.djs-palette [data-action^="domainStory-actor"]';
const LASSO_ENTRY = '.djs-palette [data-action="lasso-tool"]';

function heldPress(pointer: HeldPointer, hoverTheDropTarget: () => void): HeldGesture {
  const letGo = (): void => {
    pointerInputHeld = false;
    heldPointers.delete(pointer);
  };
  return {
    drop() {
      letGo();
      hoverTheDropTarget();
      pointer.release();
    },
    cancel() {
      letGo();
      pressEscape();
      pointer.release();
    },
  };
}

/**
 * A gesture the way a user holds one. Everything the start needs is read before its first event,
 * since a host may destroy the client from a listener of any of them; a drop reads the root again,
 * as an import in place draws a new one.
 */
function startGesture(modeler: CollaborativeModeler, kind: GestureKind): HeldGesture {
  letGoOfHeldInput();
  const container = service<Canvas>(modeler, "canvas").getContainer();
  const freeCanvas = freeCanvasPoint(container);
  if (kind === "move") {
    const hit = requiredElement(container, `[data-element-id="${MOVIEGOER}"] .djs-hit`);
    const at = centreOf(hit);
    const pointer = pressOn(hit, at);
    heldPointers.add(pointer);
    pointerInputHeld = true;
    const movedTo = shiftedBy(at, STEP_PX);
    pointer.moveTo(movedTo);
    return heldPress(pointer, () => pointer.moveTo(movedTo, rootGraphicsOf(modeler)));
  }
  const entry = requiredElement(container, CREATE_ENTRY);
  const overThePalette = centreOf(requiredElement(container, ".djs-palette"));
  const pointer = clickOn(entry);
  pointerInputHeld = true;
  if (kind === "create") pointer.moveTo(freeCanvas, rootGraphicsOf(modeler));
  else pointer.moveTo(overThePalette);
  return {
    drop() {
      pointerInputHeld = false;
      pointer.moveTo(freeCanvas, rootGraphicsOf(modeler));
      pointer.release();
    },
    cancel() {
      pointerInputHeld = false;
      pressEscape();
    },
  };
}

/** A click on the palette's lasso, then the pointer moves onto free canvas without a press. */
function armTool(modeler: CollaborativeModeler): void {
  letGoOfHeldInput();
  const container = service<Canvas>(modeler, "canvas").getContainer();
  const emptyCanvas = rootGraphicsOf(modeler);
  const freeCanvas = freeCanvasPoint(container);
  const pointer = clickOn(requiredElement(container, LASSO_ENTRY));
  pointerInputHeld = true;
  pointer.moveTo(shiftedBy(freeCanvas, -STEP_PX), emptyCanvas);
  pointer.moveTo(freeCanvas, emptyCanvas);
}

/**
 * egon-core names the arrow markers of each SVG export with a random suffix, so two exports of
 * the same picture differ in those names alone; the kit compares pictures, so they are numbered.
 */
function withStableMarkerIds(svg: string): string {
  const markerIds = [...svg.matchAll(/<marker id="([^"]+)"/g)].map((match) => match[1]!);
  return markerIds.reduce((text, id, index) => text.split(id).join(`marker-${index}`), svg);
}

function mountInAttachedHost(factory: typeof createCollaborativeModeler): CollaborativeModeler {
  const probe = new EditedElementProbe();
  const modeler = factory({ additionalModules: [probe.module] });
  probes.set(modeler, probe);
  mounted.push(modeler);
  const host = attachedHost();
  hostOf.set(modeler, host);
  hosts.push(host);
  modeler.attachTo(host);
  return modeler;
}

const harness: ConformanceHarness = {
  create: async () => mountInAttachedHost(createCollaborativeModeler),
  createReadonly: async () => mountInAttachedHost(createCollaborativeViewer),
  canonicalTexts: [...CANONICAL_TEXTS],
  looseTexts: [minified(CANONICAL_TEXTS[2]!), ...LEGACY_TEXTS, "", " \n"],
  invalidTexts: [...INVALID_TEXTS],
  probeTexts: [
    CANONICAL_TEXTS[0]!.slice(0, CANONICAL_TEXTS[0]!.indexOf('"waypoints"')),
    withDanglingActivity(CANONICAL_TEXTS[0]!),
  ],
  foreignTexts: [
    { text: withForeignFields(CANONICAL_TEXTS[0]!), mustSurvive: [...FOREIGN_MUST_SURVIVE] },
  ],
  viewState: { x: 120, y: 80, width: 640, height: 480 },
  mutate: (modeler) => addActor(modeler),
  configMutations: [
    {
      name: "add an actor icon to the icon set",
      run: (modeler) => story(modeler).extensions.addIcon("actor", "Robot", ROBOT_ICON),
    },
  ],
  undo: (modeler) => service<CommandStack>(modeler, "commandStack").undo(),
  redo: (modeler) => service<CommandStack>(modeler, "commandStack").redo(),
  openInteraction: (modeler) => openLabelEditor(modeler),
  interactionState(modeler) {
    const elementId = editedElementId(modeler);
    if (elementId === undefined) return undefined;
    return {
      elementId,
      text: service<{ getValue(): string }>(modeler, "directEditing").getValue(),
    };
  },
  commitInteraction: (modeler) => confirmLabelEditor(modeler),
  moveElement(modeler) {
    const moviegoer = service<ElementRegistry>(modeler, "elementRegistry").get(MOVIEGOER) as Shape;
    service<Modeling>(modeler, "modeling").moveElements([moviegoer], { x: 120, y: 80 });
    return MOVIEGOER;
  },
  exportImage: async (modeler) =>
    withStableMarkerIds((await story(modeler).extensions.exportSVG()).svg),
  startPan,
  startGesture,
  armTool,
};

describe("collaborative-modeler conformance", () => {
  afterEach(() => {
    letGoOfHeldInput();
    mounted.splice(0).forEach((modeler) => modeler.destroy());
    hosts.splice(0).forEach((host) => host.parentElement?.remove());
  });

  registerConformance(harness, (name, run) => it(name, run, CASE_TIMEOUT_MS), {
    onSkip: (caseName, reason) => {
      throw new Error(`${caseName} skipped: ${reason}`);
    },
    onAdvisory: (caseName, advice) => {
      throw new Error(`${caseName} advises: ${advice}`);
    },
  });

  it("runs every case of the kit", () => {
    expect(conformanceCases().length).toBeGreaterThan(0);
  });
});

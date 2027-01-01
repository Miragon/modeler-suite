import "../../src/style/domain-storytelling.css";

import type CommandStack from "diagram-js/lib/command/CommandStack";
import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EditorActions from "diagram-js/lib/features/editor-actions/EditorActions";
import type Modeling from "diagram-js/lib/features/modeling/Modeling";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Shape } from "diagram-js/lib/model/Types";
import { EMPTY_DOCUMENT, EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it, vi } from "vitest";
import type {
  CollaborativeDomainStoryModeler,
  DomainStoryModelerOptions,
} from "../../src/index.js";
import { canvasSvg, mounts } from "./support/mount.js";
import { ReplayBarOnCanvas } from "./support/replay-bar.js";
import { TestReplayChrome } from "./support/replay-chrome.js";
import { MOVIEGOER, storyNumbered } from "./support/stories.js";

const SECOND_ACTIVITY = "connection_hands";

async function story(
  text = EXAMPLE_DOCUMENT,
  mount: (options?: DomainStoryModelerOptions) => CollaborativeDomainStoryModeler = (options) =>
    mounts.modeler(options),
) {
  const modeler = mount();
  await modeler.importText(text);
  const chrome = new TestReplayChrome();
  return { modeler, chrome, bar: new ReplayBarOnCanvas(modeler) };
}

function isDrawn(modeler: CollaborativeDomainStoryModeler, id: string): boolean {
  const graphics = modeler.diagram.container.querySelector(`[data-element-id="${id}"]`);
  return graphics !== null && getComputedStyle(graphics).display !== "none";
}

function moveMoviegoer(modeler: CollaborativeDomainStoryModeler): void {
  const shape = modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER) as Shape;
  modeler.diagram.get<Modeling>("modeling").moveShape(shape, { x: 5, y: 0 });
}

/** The SVG without the random part of its marker's id, which differs in every export. */
async function picture(modeler: CollaborativeDomainStoryModeler): Promise<string> {
  const { svg } = await modeler.extensions.exportSVG();
  return svg.replaceAll(/(marker-activity-[^-"]+-[^-"]+-)\w+/g, "$1");
}

const nextFrames = () =>
  new Promise<void>((resolve) =>
    requestAnimationFrame(() =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
    ),
  );

describe("StoryReplay", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("tells the story from its first sentence, the bar with the focus and the menu closed", async () => {
    const { modeler, chrome, bar } = await story();
    expect(modeler.replay.isRunning()).toBe(false);
    expect(bar.element).toBeNull();

    modeler.replay.start(chrome);

    expect(modeler.replay.isRunning()).toBe(true);
    expect(chrome.menuClosings()).toBe(1);
    expect(bar.element?.getAttribute("role")).toBe("group");
    expect(bar.element?.getAttribute("aria-label")).toBe("Replay");
    expect(bar.readout()).toBe("1 of 2");
    expect(document.activeElement).toBe(bar.button("Next sentence"));
    expect(isDrawn(modeler, SECOND_ACTIVITY)).toBe(false);
    expect(isDrawn(modeler, "shape_note")).toBe(true);
    expect(chrome.tooltips()).toEqual([
      "Previous sentence ←",
      "Next sentence →",
      "Show groups",
      "Exit replay Esc",
    ]);
  });

  it("announces each sentence with its place, in a region that was there before", async () => {
    const { modeler, chrome, bar } = await story();
    const region = modeler.diagram.container.querySelector('[role="status"]');
    expect(region?.textContent).toBe("");
    modeler.replay.start(chrome);
    expect(bar.announced()).toBe("Sentence 1 of 2. Moviegoer asks for Two seats at Cashier");
    bar.button("Next sentence").click();
    expect(bar.announced()).toBe("Sentence 2 of 2. Cashier hands over Ticket to Moviegoer");
    expect(modeler.diagram.container.querySelector('[role="status"]')).toBe(region);
    modeler.replay.stop();
    expect(bar.announced()).toBe("");
  });

  it("counts the steps, whatever their numbers, and tells parallel sentences together", async () => {
    const { modeler, chrome, bar } = await story(storyNumbered([2, 7, 7]));
    modeler.replay.start(chrome);
    expect(bar.readout()).toBe("1 of 2");
    bar.button("Next sentence").click();
    expect(bar.readout()).toBe("2 of 2");
    expect(bar.announced()).toBe("Sentence 2 of 2. Anna says 7 to Ben. Anna says 7 to Ben");
  });

  it("disables the button at each end without taking its focus", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    const previous = bar.button("Previous sentence");
    const next = bar.button("Next sentence");
    expect(previous.getAttribute("aria-disabled")).toBe("true");
    expect(next.getAttribute("aria-disabled")).toBe("false");

    next.click();
    expect(bar.readout()).toBe("2 of 2");
    expect(isDrawn(modeler, SECOND_ACTIVITY)).toBe(true);
    expect(next.getAttribute("aria-disabled")).toBe("true");
    expect(next.disabled).toBe(false);
    expect(document.activeElement).toBe(next);
    next.click();
    expect(bar.readout()).toBe("2 of 2");
    previous.click();
    expect(bar.readout()).toBe("1 of 2");
  });

  it("offers the groups only where the story has some, hidden at first", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    const groups = bar.button("Show groups");
    expect(groups.getAttribute("aria-pressed")).toBe("false");
    expect(isDrawn(modeler, "shape_box_office")).toBe(false);
    groups.click();
    expect(groups.getAttribute("aria-pressed")).toBe("true");
    expect(isDrawn(modeler, "shape_box_office")).toBe(true);
    groups.click();
    expect(isDrawn(modeler, "shape_box_office")).toBe(false);

    const ungrouped = JSON.parse(EXAMPLE_DOCUMENT) as {
      domainStory: { businessObjects: { id: string; parent?: string }[] };
    };
    ungrouped.domainStory.businessObjects = ungrouped.domainStory.businessObjects
      .filter(({ id }) => id !== "shape_box_office")
      .map(({ parent: _parent, ...element }) => element);
    await modeler.importText(JSON.stringify(ungrouped));
    modeler.replay.start(chrome);
    expect(getComputedStyle(bar.button("Show groups")).display).toBe("none");
  });

  it("starts over when it is started again", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    bar.button("Next sentence").click();
    modeler.replay.start(chrome);
    expect(bar.readout()).toBe("1 of 2");
    expect(modeler.diagram.container.querySelectorAll(".story-replay")).toHaveLength(1);
    expect(chrome.tooltips()).toHaveLength(4);
  });

  it("gives the focus back to the canvas, and the whole story, on Exit replay", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    bar.button("Exit replay").click();
    expect(bar.element).toBeNull();
    expect(chrome.tooltips()).toEqual([]);
    expect(modeler.replay.isRunning()).toBe(false);
    expect(document.activeElement).toBe(canvasSvg(modeler));
    expect(isDrawn(modeler, SECOND_ACTIVITY)).toBe(true);
  });

  it.each([
    ["a change", (modeler: CollaborativeDomainStoryModeler) => moveMoviegoer(modeler)],
    [
      "an undo",
      (modeler: CollaborativeDomainStoryModeler) =>
        modeler.diagram.get<EditorActions>("editorActions").trigger("undo", {}),
    ],
    [
      "an import",
      (modeler: CollaborativeDomainStoryModeler) => modeler.importText(storyNumbered([1])),
    ],
  ])("ends with %s, the focus back on the canvas", async (_what, change) => {
    const { modeler, chrome, bar } = await story();
    moveMoviegoer(modeler);
    modeler.replay.start(chrome);
    await Promise.resolve(change(modeler));
    expect(modeler.extensions.getReplayState().active).toBe(false);
    expect(modeler.replay.isRunning()).toBe(false);
    expect(bar.element).toBeNull();
    expect(document.activeElement).toBe(canvasSvg(modeler));
  });

  it("leaves the focus where the user has it when it ends", async () => {
    const { modeler, chrome, bar } = await story();
    const field = document.createElement("input");
    document.body.append(field);
    try {
      modeler.replay.start(chrome);
      field.focus();
      moveMoviegoer(modeler);
      expect(bar.element).toBeNull();
      expect(document.activeElement).toBe(field);
    } finally {
      field.remove();
    }
  });

  it("goes on after a text the import refuses and under the read-only lock", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    await expect(modeler.importText("{")).rejects.toThrow();
    modeler.setReadOnly(true);
    expect(modeler.replay.isRunning()).toBe(true);
    bar.button("Next sentence").click();
    expect(bar.readout()).toBe("2 of 2");
  });

  it("starts on a read-only story and in the viewer", async () => {
    const locked = await story();
    locked.modeler.setReadOnly(true);
    locked.modeler.replay.start(locked.chrome);
    expect(locked.bar.readout()).toBe("1 of 2");

    const viewed = await story(EXAMPLE_DOCUMENT, (options) => mounts.viewer(options));
    viewed.modeler.replay.start(viewed.chrome);
    expect(viewed.bar.readout()).toBe("1 of 2");
  });

  it("has nothing to tell without a numbered activity", async () => {
    const { modeler, chrome, bar } = await story(EMPTY_DOCUMENT);
    expect(modeler.replay.isPossible()).toBe(false);
    modeler.replay.start(chrome);
    expect(bar.element).toBeNull();
    expect(chrome.menuClosings()).toBe(0);
    await modeler.importText(EXAMPLE_DOCUMENT);
    expect(modeler.replay.isPossible()).toBe(true);
  });

  it("changes no document, no history and no export", async () => {
    const { modeler, chrome, bar } = await story();
    const changed = vi.fn();
    modeler.onContentChanged(changed);
    const svg = await picture(modeler);
    modeler.replay.start(chrome);
    bar.button("Show groups").click();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(await picture(modeler)).toBe(svg);
    modeler.replay.stop();
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
    expect(changed).not.toHaveBeenCalled();
  });

  it("goes with the modeler", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    modeler.destroy();
    expect(bar.element).toBeNull();
    expect(chrome.tooltips()).toEqual([]);
    expect(modeler.replay.isRunning()).toBe(false);
    expect(modeler.replay.isPossible()).toBe(false);
    modeler.replay.start(chrome);
    modeler.replay.stop();
  });

  it("stands above what the chrome covers and follows it when the canvas changes its size", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    const host = modeler.diagram.container.parentElement!;
    const box = () => bar.element!.getBoundingClientRect();
    expect(box().bottom).toBeCloseTo(768 - 64, 0);
    expect((box().left + box().right) / 2).toBeCloseTo(1024 / 2, 0);

    chrome.coverBottom(92);
    host.style.width = "390px";
    await nextFrames();
    expect(box().bottom).toBeCloseTo(768 - 92, 0);
    expect((box().left + box().right) / 2).toBeCloseTo(390 / 2, 0);
    expect(box().left).toBeGreaterThanOrEqual(24);
  });

  it("stands above the host's toasts for as long as one is there", async () => {
    const { modeler, chrome, bar } = await story();
    const bottom = () => bar.element!.getBoundingClientRect().bottom;
    chrome.showToasts(90);
    try {
      modeler.replay.start(chrome);
      expect(bottom()).toBeCloseTo(756 - 90 - 12, 0);
      chrome.showToasts(140);
      await nextFrames();
      expect(bottom()).toBeCloseTo(756 - 140 - 12, 0);
      chrome.showToasts(0);
      await nextFrames();
      expect(bottom()).toBeCloseTo(768 - 64, 0);
    } finally {
      chrome.root.remove();
    }
  });

  it("selects only what it shows, also with Select all and after a step back", async () => {
    const { modeler, chrome, bar } = await story();
    const selection = modeler.diagram.get<Selection>("selection");
    const selected = () => selection.get().map(({ id }) => id);
    modeler.replay.start(chrome);
    modeler.diagram.get<EditorActions>("editorActions").trigger("selectElements", {});
    expect(selected()).toContain(MOVIEGOER);
    for (const id of selected()) expect(isDrawn(modeler, id), id).toBe(true);
    expect(selected()).not.toContain("shape_ticket");

    bar.button("Next sentence").click();
    modeler.diagram.get<EditorActions>("editorActions").trigger("selectElements", {});
    expect(selected()).toContain("shape_ticket");
    bar.button("Previous sentence").click();
    expect(selected()).not.toContain("shape_ticket");
    expect(selected()).toContain(MOVIEGOER);

    modeler.replay.stop();
    modeler.diagram.get<EditorActions>("editorActions").trigger("selectElements", {});
    expect(selected()).toContain("shape_ticket");
  });

  it("draws the number of the current sentence in the text role, not white on white", async () => {
    const { modeler, chrome } = await story();
    modeler.replay.start(chrome);
    const number = modeler.diagram.container.querySelector(
      ".egon-replay-current .djs-labelNumber",
    )!;
    const probe = document.createElement("span");
    probe.style.color = "var(--cd-ui-text)";
    modeler.diagram.container.append(probe);
    const text = getComputedStyle(probe).color;
    probe.remove();
    expect(text).not.toBe("rgb(255, 255, 255)");
    expect(getComputedStyle(number).fill).toBe(text);
  });
});

describe("the keys of a running replay", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  it("step, jump and exit, on the bar", async () => {
    const { modeler, chrome, bar } = await story(storyNumbered([1, 2, 3, 4, 5]));
    modeler.replay.start(chrome);
    const after = (key: string) => {
      expect(bar.press(key).defaultPrevented).toBe(true);
      return bar.readout();
    };
    expect(after("ArrowRight")).toBe("2 of 5");
    expect(after("PageDown")).toBe("3 of 5");
    expect(after("ArrowLeft")).toBe("2 of 5");
    expect(after("PageUp")).toBe("1 of 5");
    expect(after("End")).toBe("5 of 5");
    expect(after("ArrowRight")).toBe("5 of 5");
    expect(after("Home")).toBe("1 of 5");
    after("Escape");
    expect(bar.element).toBeNull();
    expect(document.activeElement).toBe(canvasSvg(modeler));
  });

  it("work on the canvas too, where an arrow then moves no selected element", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    canvasSvg(modeler).focus();
    const shape = modeler.diagram.get<ElementRegistry>("elementRegistry").get(MOVIEGOER)!;
    modeler.diagram.get<Selection>("selection").select(shape);
    bar.press("ArrowRight");
    expect(bar.readout()).toBe("2 of 2");
    expect(modeler.exportText()).toBe(EXAMPLE_DOCUMENT);
    bar.press("Escape");
    expect(bar.element).toBeNull();
    bar.press("ArrowRight");
    expect(modeler.exportText()).not.toBe(EXAMPLE_DOCUMENT);
  });

  it("leave combinations to the canvas and the page, and other fields their keys", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    for (const modifier of ["ctrlKey", "metaKey", "altKey", "shiftKey"])
      expect(bar.press("ArrowRight", { [modifier]: true }).defaultPrevented).toBe(false);
    const field = document.createElement("input");
    modeler.diagram.container.append(field);
    field.focus();
    bar.press("ArrowRight");
    expect(bar.readout()).toBe("1 of 2");
  });

  it("leave Escape to an armed lasso first", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    canvasSvg(modeler).focus();
    modeler.diagram.get<EditorActions>("editorActions").trigger("lassoTool", {});
    bar.press("Escape");
    expect(modeler.replay.isRunning()).toBe(true);
    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
    bar.press("Escape");
    expect(modeler.replay.isRunning()).toBe(false);
  });

  it("are the canvas's again once it ended", async () => {
    const { modeler, chrome, bar } = await story();
    modeler.replay.start(chrome);
    modeler.replay.stop();
    expect(bar.press("PageDown").defaultPrevented).toBe(false);
  });
});

describe("the view of a running replay", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  function sentenceBox(modeler: CollaborativeDomainStoryModeler) {
    const boxes = [
      ...modeler.diagram.container.querySelectorAll(".egon-replay-current > .djs-visual"),
    ].map((visual) => visual.getBoundingClientRect());
    return {
      left: Math.min(...boxes.map(({ left }) => left)),
      top: Math.min(...boxes.map(({ top }) => top)),
      right: Math.max(...boxes.map(({ right }) => right)),
      bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
    };
  }

  function expectInView(modeler: CollaborativeDomainStoryModeler, bar: ReplayBarOnCanvas) {
    const box = sentenceBox(modeler);
    expect(box.left).toBeGreaterThanOrEqual(24 - 0.5);
    expect(box.top).toBeGreaterThanOrEqual(88 - 0.5);
    expect(box.right).toBeLessThanOrEqual(1024 - 24 + 0.5);
    expect(box.bottom).toBeLessThanOrEqual(bar.element!.getBoundingClientRect().top);
  }

  it("moves to a sentence outside the free area at the same zoom, and stays for one inside", async () => {
    const { modeler, chrome, bar } = await story();
    const canvas = modeler.diagram.get<Canvas>("canvas");
    canvas.viewbox({ x: 2000, y: 2000, width: 1024, height: 768 });
    modeler.replay.start(chrome);
    expectInView(modeler, bar);
    expect(canvas.zoom()).toBeCloseTo(1, 3);

    canvas.viewbox({ x: -150, y: -100, width: 1024, height: 768 });
    const before = canvas.viewbox();
    bar.press("ArrowRight");
    expect(canvas.viewbox()).toMatchObject({ x: before.x, y: before.y, scale: before.scale });
  });

  it("zooms out for a sentence larger than the free area, and never in", async () => {
    const { modeler, chrome, bar } = await story();
    const canvas = modeler.diagram.get<Canvas>("canvas");
    canvas.viewbox({ x: 0, y: 0, width: 256, height: 192 });
    modeler.replay.start(chrome);
    expectInView(modeler, bar);
    const zoom = canvas.zoom();
    expect(zoom).toBeLessThan(4);
    expect(zoom).toBeGreaterThan(1);
    canvas.viewbox({ x: 0, y: 0, width: 4096, height: 3072 });
    bar.press("ArrowRight");
    expect(canvas.zoom()).toBeCloseTo(0.25, 3);
  });
});

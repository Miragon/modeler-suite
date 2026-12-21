/**
 * The view of the contract factory as far as it runs without a canvas (src/collaborative/view.ts):
 * what a host's view state is taken for, the fit, a free area that throws, the content box and
 * the wait for the canvas.
 */
import type { ElementBounds } from "@miragon/modeler-api";
import { afterEach, describe, expect, it, vi } from "vitest";

import { BoardStore, createBoardDoc, type Viewport } from "../src/index.js";
import {
  type BoardSession,
  BoardViewControl,
  MAX_ZOOM,
  MIN_ZOOM,
} from "../src/collaborative/view.js";
import { box, session } from "./support/board-session.js";
import { BOARD_A, BOARD_B, BOARD_EMPTY } from "./support/board-texts.js";

const macrotask = (): Promise<void> => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("a view a host hands in", () => {
  it("is taken when it has three finite numbers, and nothing else of it is kept", () => {
    expect(BoardViewControl.asViewport({ x: -150, y: 60, zoom: 0.5 })).toEqual({
      x: -150,
      y: 60,
      zoom: 0.5,
    });
    expect(BoardViewControl.asViewport({ x: 0, y: 0, zoom: 1, scale: 3, inner: {} })).toEqual({
      x: 0,
      y: 0,
      zoom: 1,
    });
  });

  it("has its zoom held to the board's range, 0.1 to 4", () => {
    expect([MIN_ZOOM, MAX_ZOOM]).toEqual([0.1, 4]);
    expect(BoardViewControl.asViewport({ x: 1, y: 2, zoom: 0.01 })).toEqual({
      x: 1,
      y: 2,
      zoom: 0.1,
    });
    expect(BoardViewControl.asViewport({ x: 1, y: 2, zoom: 40 })).toEqual({ x: 1, y: 2, zoom: 4 });
    expect(BoardViewControl.asViewport({ x: 1, y: 2, zoom: 0.1 })).toEqual({
      x: 1,
      y: 2,
      zoom: 0.1,
    });
    expect(BoardViewControl.asViewport({ x: 1, y: 2, zoom: 4 })).toEqual({ x: 1, y: 2, zoom: 4 });
  });

  it.each([
    ["null", null],
    ["undefined", undefined],
    ["a string", "0,0,1"],
    ["a number", 1],
    ["an array", [0, 0, 1]],
    ["an empty object", {}],
    ["no zoom", { x: 0, y: 0 }],
    ["a number as text", { x: "0", y: 0, zoom: 1 }],
    ["NaN", { x: Number.NaN, y: 0, zoom: 1 }],
    ["an infinite offset", { x: 0, y: Number.POSITIVE_INFINITY, zoom: 1 }],
    ["an infinite zoom", { x: 0, y: 0, zoom: Number.POSITIVE_INFINITY }],
    ["a zoom of zero", { x: 0, y: 0, zoom: 0 }],
    ["a negative zoom", { x: 0, y: 0, zoom: -1 }],
    ["a diagram-js viewbox", { x: 0, y: 0, width: 800, height: 600, scale: 1 }],
  ])("is ignored when it is %s", (_name, state) => {
    expect(BoardViewControl.asViewport(state)).toBeUndefined();
  });
});

describe("the fit", () => {
  // React Flow's fit with the board's padding: the content is centred in the box at the largest
  // zoom that leaves 88 px at the top (the toolbar's band) and 24 px on the other sides, and then
  // moved only as far as one of those sides asks. In 800 x 600 that is 752 x 488 px of room.
  const fitOf = (
    text: string,
    host: Element | null,
    insets?: { top: number; right: number; bottom: number; left: number },
  ): Viewport => {
    const state = { ...session(), host };
    const store = new BoardStore(createBoardDoc(text));
    const options = insets ? { freeArea: { insets: () => insets } } : {};
    return new BoardViewControl(state, store, options, Promise.resolve()).control().fitted();
  };

  it("puts a wide board between the side margins, in the middle of the height", () => {
    // board A is 1000 x 420 at 0,0: the width decides
    const view = fitOf(BOARD_A, box(800, 600));
    expect(view.zoom).toBeCloseTo(752 / 1000, 10);
    expect(view.x).toBeCloseTo(24, 10);
    expect(view.y).toBeCloseTo(300 - 210 * 0.752, 10);
  });

  it("puts a high board under the toolbar's band, not in the middle of the height", () => {
    // board B is 1200 x 860 at 0,0: the height decides, and the middle would reach into the band
    const view = fitOf(BOARD_B, box(800, 600));
    const zoom = 488 / 860;
    expect(view.zoom).toBeCloseTo(zoom, 10);
    expect(view.x).toBeCloseTo(400 - 600 * zoom, 10);
    expect(view.y).toBeCloseTo(88, 10);
    expect(view.y + 860 * view.zoom).toBeCloseTo(600 - 24, 10);
  });

  it("is the same for the same text in the same box", () => {
    expect(fitOf(BOARD_A, box(800, 600))).toEqual(fitOf(BOARD_A, box(800, 600)));
    expect(fitOf(BOARD_A, box(800, 600))).not.toEqual(fitOf(BOARD_A, box(1200, 600)));
  });

  it("fits into what the host's insets leave and starts behind them", () => {
    const insets = { top: 0, right: 0, bottom: 0, left: 300 };
    const view = fitOf(BOARD_A, box(1100, 600), insets);
    const free = fitOf(BOARD_A, box(800, 600));
    expect(view).toEqual({ x: free.x + 300, y: free.y, zoom: free.zoom });
  });

  it.each([
    ["the board is empty", BOARD_EMPTY, box(800, 600), undefined],
    ["the board is not attached", BOARD_A, null, undefined],
    ["the host has no size", BOARD_A, box(0, 600), undefined],
    [
      "the insets leave no room",
      BOARD_A,
      box(800, 600),
      { top: 0, right: 400, bottom: 0, left: 400 },
    ],
  ])("is the plain view at zoom 1 while %s", (_name, text, host, insets) => {
    expect(fitOf(text, host, insets)).toEqual({ x: 0, y: 0, zoom: 1 });
  });

  it("goes on with the insets it had when the host's free area throws, and says so once", () => {
    const complaints = vi.spyOn(console, "error").mockImplementation(() => undefined);
    let answer: "nothing" | "panel" | "throw" = "throw";
    const options = {
      freeArea: {
        insets() {
          if (answer === "throw") throw new Error("the side panel is gone");
          return { top: 0, right: 0, bottom: 0, left: answer === "panel" ? 300 : 0 };
        },
      },
    };
    const view = new BoardViewControl(
      { ...session(), host: box(1100, 600) },
      new BoardStore(createBoardDoc(BOARD_A)),
      options,
      Promise.resolve(),
    ).control();
    // no answer yet: the whole box
    expect(view.fitted()).toEqual(fitOf(BOARD_A, box(1100, 600)));
    answer = "panel";
    const beside = view.fitted();
    expect(beside).toEqual(
      fitOf(BOARD_A, box(1100, 600), { top: 0, right: 0, bottom: 0, left: 300 }),
    );
    answer = "throw";
    expect(view.fitted()).toEqual(beside);
    expect(complaints.mock.calls).toHaveLength(1);
    expect(complaints.mock.calls[0]?.slice(0, 2)).toEqual([
      "[board]",
      "options.freeArea.insets() failed: the side panel is gone",
    ]);
  });

  it("has a tight content box from the document, and none for an empty board", () => {
    const boundsOf = (text: string): ElementBounds | undefined =>
      new BoardViewControl(session(), new BoardStore(createBoardDoc(text)), {}, Promise.resolve())
        .control()
        .contentBounds();
    expect(boundsOf(BOARD_A)).toEqual({ x: 0, y: 0, width: 1000, height: 420 });
    expect(boundsOf(BOARD_B)).toEqual({ x: 0, y: 0, width: 1200, height: 860 });
    expect(boundsOf(BOARD_EMPTY)).toBeUndefined();
  });
});

describe("the wait for the canvas", () => {
  const waitOn = (state: BoardSession, mounted: Promise<void>): (() => boolean) => {
    const view = new BoardViewControl(
      state,
      new BoardStore(createBoardDoc(BOARD_A)),
      {},
      mounted,
    ).control();
    let drawn = false;
    void view.rendered().then(() => (drawn = true));
    return () => drawn;
  };

  it("is one macrotask for a board that was never attached", async () => {
    const drawn = waitOn(session(), new Promise<void>(() => undefined));
    await macrotask();
    await macrotask();
    expect(drawn()).toBe(true);
  });

  it("lasts until the canvas of an attached board exists, and one macrotask more", async () => {
    let exists!: () => void;
    const mounted = new Promise<void>((resolve) => {
      exists = resolve;
    });
    const drawn = waitOn({ ...session(), host: box(800, 600) }, mounted);
    for (let turn = 0; turn < 5; turn++) await macrotask();
    expect(drawn()).toBe(false);
    exists();
    await macrotask();
    await macrotask();
    expect(drawn()).toBe(true);
  });

  it("leaves no timer behind once the canvas came or the board went", async () => {
    vi.useFakeTimers();
    const view = new BoardViewControl(
      { ...session(), host: box(800, 600) },
      new BoardStore(createBoardDoc(BOARD_A)),
      {},
      Promise.resolve(),
    ).control();
    const drawn = view.rendered();
    await vi.advanceTimersByTimeAsync(0);
    await drawn;
    // the ten seconds it would have waited for a canvas that never appears
    expect(vi.getTimerCount()).toBe(0);
  });
});

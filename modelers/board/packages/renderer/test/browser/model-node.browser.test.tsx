/**
 * A model node (src/nodes/model-node.tsx): what its frame draws and what its own controls write.
 * The editor in a model node has its own file (overlay-surface.browser.test.tsx).
 *
 * Beyond the kit, the two checks designIQ's kit page ran after its cases: a model node of an
 * embedded board gets the host's editor, and arming it follows the arm rules. designIQ ran them
 * with its product editors; here the editor is the test host's, which records what the board asks
 * of it. And what an import does to a model that is edited in place: it leaves the view alone
 * while the model is armed or the board moves to arm it.
 */
import { afterEach, describe, expect, it } from "vitest";
import { BOARD_B, MODEL_PATH, BOARD_A } from "../support/board-texts.js";
import { type MountedBoard, mountBoard } from "../support/mount-board.js";
import { click, centreOf } from "../support/pointer.js";
import { createTestHost } from "../support/test-host.js";
import type { Viewport } from "../../src/index.js";

describe("the frame of a model node", () => {
  let mounted: MountedBoard | undefined;

  async function mount(...args: Parameters<typeof mountBoard>): Promise<MountedBoard> {
    mounted = await mountBoard(...args);
    return mounted;
  }

  afterEach(() => {
    mounted?.destroy();
    mounted = undefined;
  });

  function present<T>(value: T | null | undefined, what: string): T {
    if (value === null || value === undefined) throw new Error(`the board shows no ${what}`);
    return value;
  }

  const part = <T extends Element = HTMLElement>(within: Element, selector: string): T =>
    present(within.querySelector<T>(selector), selector);

  const texts = (elements: Iterable<Element>): Array<string | null> =>
    [...elements].map((element) => element.textContent);

  describe("a model node", () => {
    const NODE = "n_order";
    const frameOf = (board: MountedBoard): HTMLElement => part(board.node(NODE), ".board-node");

    it("names its file as the host describes it", async () => {
      const host = createTestHost({
        describe: { [MODEL_PATH]: { title: "Order to cash", kind: "BPMN" } },
      });
      const board = await mount(BOARD_B, { host });
      const frame = frameOf(board);

      expect(frame.matches("[data-armed='false'][data-strategy='overlay']")).toBe(true);
      const header = part(frame, ":scope > header.board-node__header");
      expect(
        header.querySelector(
          ":scope > .board-node__grip + .board-node__title + .board-node__notation + button.board-node__arm",
        ),
      ).not.toBeNull();
      expect(part(header, ".board-node__title").textContent).toBe("Order to cash");
      expect(part(header, ".board-node__notation").textContent).toBe("BPMN");
      expect(part(header, ".board-node__arm").textContent).toBe("Edit");
      expect(frame.querySelector(":scope > header + .board-node__body")).not.toBeNull();
      expect(board.element.querySelector(".board-slot--error")).toBeNull();
    });

    const VERSIONED_PATH = "processes/order.v2.bpmn";

    it.each([
      ["has no describe", undefined],
      ["does not know the file", {}],
    ] as const)(
      "names its file by the name up to its first dot when the host %s",
      async (_how, describe) => {
        const host = createTestHost({ models: [VERSIONED_PATH], describe });
        const board = await mount(BOARD_B.replace(MODEL_PATH, VERSIONED_PATH), { host });
        const header = part(frameOf(board), ".board-node__header");

        expect(part(header, ".board-node__title").textContent).toBe("order");
        expect(part(header, ".board-node__notation").textContent).toBe("");
        expect(host.events).toEqual([{ event: "open", nodeId: NODE, path: VERSIONED_PATH }]);
      },
    );

    it("is inert as a preview and keeps the board out of its body while armed", async () => {
      const board = await mount(BOARD_B, { host: createTestHost() });
      const { runtime } = board;
      await expect.poll(() => runtime.mounted(NODE)).toBe(true);
      const frame = frameOf(board);
      const body = part(frame, ".board-node__body");
      const button = part(frame, ".board-node__arm");
      expect(body.className).toBe("board-node__body");
      expect(body.inert).toBe(true);

      click(button);
      await expect.poll(() => runtime.armedId(), { timeout: 5000 }).toBe(NODE);
      await expect.poll(() => frame.dataset.armed).toBe("true");
      expect(body.className).toBe("board-node__body nodrag nopan nowheel nokey");
      expect(body.inert).toBe(false);
      expect(button.textContent).toBe("Done");

      click(button);
      await expect.poll(() => runtime.armedId(), { timeout: 5000 }).toBeNull();
      await expect.poll(() => frame.dataset.armed).toBe("false");
      expect(body.className).toBe("board-node__body");
      expect(body.inert).toBe(true);
      expect(button.textContent).toBe("Edit");
    });

    it("says that the file cannot be shown on a host without models", async () => {
      const board = await mount(BOARD_B, { host: {} });
      const frame = frameOf(board);
      await expect.poll(() => board.runtime.mounted(NODE)).toBe(false);

      const block = part(frame, ".board-node__body > .board-slot.board-slot--error[role='alert']");
      expect(texts(block.children)).toEqual([MODEL_PATH, "cannot be shown here"]);
      expect(part(block, "strong").textContent).toBe(MODEL_PATH);
      expect(frame.querySelector(".board-surface, .board-engine")).toBeNull();
      expect(part(frame, ".board-node__title").textContent).toBe("order-to-cash");
      expect(part(frame, ".board-node__body").inert).toBe(true);
    });

    it("says that it names no file once its path is gone, and ends the editor", async () => {
      const host = createTestHost();
      const board = await mount(BOARD_B, { host });
      await expect.poll(() => board.runtime.mounted(NODE)).toBe(true);
      const frame = frameOf(board);

      board.modeler.board.store.gesture((tx) => tx.update(NODE, { file: undefined }));
      await expect.poll(() => board.runtime.mounted(NODE)).toBe(false);
      const block = part(frame, ".board-node__body > .board-slot--error");
      expect(texts(block.children)).toEqual(["", "names no file"]);
      expect(frame.querySelector(".board-surface, .board-engine")).toBeNull();
      expect(host.events.map((entry) => entry.event)).toEqual(["open", "destroy"]);
    });
  });
});

describe("a model node of an embedded board", () => {
  let mounted: MountedBoard | undefined;
  const others: MountedBoard[] = [];

  afterEach(() => {
    mounted?.destroy();
    mounted = undefined;
    for (const other of others.splice(0)) other.destroy();
  });

  const LAYERED = ".board-overlay-layer > .board-engine";
  /** an editor answers and the board moves within a few frames, and slower on a busy machine */
  const SOON = { timeout: 5000 };
  const count = (board: MountedBoard, selector: string): number =>
    board.element.querySelectorAll(selector).length;

  /** a double-click in the middle of a node, as a person arms a model */
  function doubleClickNode(board: MountedBoard, id: string): void {
    const wrapper = board.node(id);
    wrapper.dispatchEvent(
      new MouseEvent("dblclick", {
        bubbles: true,
        cancelable: true,
        view: window,
        ...centreOf(wrapper),
      }),
    );
  }

  /** board B as a peer left it: the remark moved, the model where it was */
  const REMARK_MOVED = BOARD_B.replace(`"x":880,"y":0`, `"x":880,"y":200`);

  describe("the model node of an embedded board", () => {
    it("mounts one editor of the host, in the node", async () => {
      const host = createTestHost();
      const board = (mounted = await mountBoard(BOARD_B, { host }));
      const { runtime } = board;
      await expect.poll(() => runtime.mounted("n_order"), SOON).toBe(true);

      expect(host.events).toEqual([{ event: "open", nodeId: "n_order", path: MODEL_PATH }]);
      expect(runtime.counters.mounts).toEqual({ n_order: 1 });
      expect(count(board, ".board-engine")).toBe(1);
      const editor = board.node("n_order").querySelector(".board-engine > [data-test-editor]");
      expect(editor?.getAttribute("data-test-editor")).toBe("n_order");
      expect(editor?.textContent).toBe(MODEL_PATH);
      expect(runtime.lines).toEqual([]);
    });

    it("is armed by a double-click at board zoom exactly 1, in the overlay layer", async () => {
      const board = (mounted = await mountBoard(BOARD_B, { host: createTestHost() }));
      const { modeler, runtime } = board;
      const zoom = (): number => (modeler.getViewState() as Viewport).zoom;
      await expect.poll(() => runtime.mounted("n_order"), SOON).toBe(true);
      // a fitted view at zoom 1 would not show the rule
      expect(zoom()).not.toBe(1);
      expect(count(board, LAYERED)).toBe(0);

      const wrapper = board.node("n_order");
      wrapper.dispatchEvent(
        new MouseEvent("dblclick", {
          bubbles: true,
          cancelable: true,
          view: window,
          ...centreOf(wrapper),
        }),
      );
      await expect.poll(() => runtime.armedId(), SOON).toBe("n_order");
      expect(zoom()).toBe(1);
      await expect
        .poll(() => count(board, `${LAYERED}[data-armed="true"][data-layout="overlay"]`), SOON)
        .toBe(1);
      // it stays so once the board rests
      await board.settle();
      expect(runtime.armedId()).toBe("n_order");
      expect(zoom()).toBe(1);
      expect(count(board, LAYERED)).toBe(1);

      // a zoom of the board makes it a preview again (the rule `disarm`), through the host's own
      // view call
      modeler.setViewState({ ...(modeler.getViewState() as Viewport), zoom: 0.5 });
      await expect.poll(() => runtime.armedId(), SOON).toBeNull();
      await expect.poll(() => count(board, LAYERED), SOON).toBe(0);
      expect(zoom()).toBe(0.5);
      expect(
        board
          .node("n_order")
          .querySelectorAll('.board-engine[data-armed="false"][data-layout="preview"]'),
      ).toHaveLength(1);
      expect(runtime.counters.arm.lateDisarms).toBe(0);
      expect(runtime.lines).toEqual([]);
    });
  });

  describe("an import while a model is edited in place", () => {
    it("leaves the view alone while the model is armed, and its editor hears nothing", async () => {
      const host = createTestHost();
      const board = (mounted = await mountBoard(BOARD_B, { host }));
      const { modeler, runtime } = board;
      await expect.poll(() => runtime.mounted("n_order"), SOON).toBe(true);
      const fitted = modeler.getViewState();
      doubleClickNode(board, "n_order");
      await expect.poll(() => runtime.armedId(), SOON).toBe("n_order");
      await board.settle();
      const armedView = modeler.getViewState();
      expect(armedView).not.toEqual(fitted);
      host.events.length = 0;

      // the host echoes the board file on every sync: the same text, then a peer's change of it
      expect(REMARK_MOVED).not.toBe(BOARD_B);
      await modeler.importText(BOARD_B);
      await modeler.importText(REMARK_MOVED);
      await board.settle();
      expect(modeler.exportText()).toBe(REMARK_MOVED);
      expect(runtime.armedId()).toBe("n_order");
      expect(modeler.getViewState()).toEqual(armedView);
      expect(host.events).toEqual([]);
      expect(count(board, `${LAYERED}[data-armed="true"]`)).toBe(1);
    });

    it("fits as usual when the import took the armed model away", async () => {
      const board = (mounted = await mountBoard(BOARD_B, { host: createTestHost() }));
      const { modeler, runtime } = board;
      await expect.poll(() => runtime.mounted("n_order"), SOON).toBe(true);
      doubleClickNode(board, "n_order");
      await expect.poll(() => runtime.armedId(), SOON).toBe("n_order");
      await board.settle();

      await modeler.importText(BOARD_A);
      await board.settle();
      const other = await mountBoard(BOARD_A);
      others.push(other);
      expect(modeler.getViewState()).toEqual(other.modeler.getViewState());
      expect(count(board, LAYERED)).toBe(0);
    });

    it("leaves the view alone while the board moves to arm the model, which is armed in the end", async () => {
      const board = (mounted = await mountBoard(BOARD_B, { host: createTestHost() }));
      const { modeler, runtime } = board;
      const zoom = (): number => (modeler.getViewState() as Viewport).zoom;
      await expect.poll(() => runtime.mounted("n_order"), SOON).toBe(true);
      const fitted = modeler.getViewState();
      // away from the fit, so that a fit would move the board under the arming
      modeler.setViewState({ x: -150, y: 60, zoom: 0.5 });
      await board.settle();

      doubleClickNode(board, "n_order");
      // the board moves first, and the node is a preview until it stands
      expect(runtime.counters.arm.transitions).toBe(1);
      expect(runtime.armedId()).toBeNull();
      await modeler.importText(REMARK_MOVED);
      expect(modeler.getViewState()).not.toEqual(fitted);
      await expect.poll(() => runtime.armedId(), SOON).toBe("n_order");
      expect(zoom()).toBe(1);
      expect(runtime.counters.arm.transitions).toBe(1);
      expect(modeler.exportText()).toBe(REMARK_MOVED);
    });
  });
});

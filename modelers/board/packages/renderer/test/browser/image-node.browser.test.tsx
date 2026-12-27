/**
 * What an image node draws (src/nodes/image-node.tsx), and what its own controls write. The
 * other nodes and the arrows have files of their own.
 */
import { afterEach, describe, expect, it } from "vitest";
import { formatBytes } from "../../src/index.js";
import { BOARD_B, IMAGE_PATH } from "../support/board-texts.js";
import { type MountedBoard, mountBoard } from "../support/mount-board.js";
import { createTestHost } from "../support/test-host.js";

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

describe("an image node", () => {
  const PICTURE =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 8 6"><path d="M0 6 4 0l4 6z"/></svg>';
  const picture = (source = PICTURE): Blob => new Blob([source], { type: "image/svg+xml" });
  const figureOf = (board: MountedBoard): HTMLElement =>
    part(board.node("n_image"), "figure.board-image");
  const drawn = (figure: Element): HTMLImageElement | null =>
    figure.querySelector<HTMLImageElement>("img.board-image__picture");

  it("draws the bytes the host has for its path", async () => {
    const bytes = picture();
    const board = await mount(BOARD_B, {
      host: createTestHost({ images: { [IMAGE_PATH]: bytes } }),
    });
    const figure = figureOf(board);

    expect(figure.dataset.missing).toBe("false");
    const image = present(drawn(figure), "picture");
    expect(image.alt).toBe("sketch.svg");
    expect(image.draggable).toBe(false);
    expect(image.src).toMatch(/^blob:/);
    expect(await (await fetch(image.src)).text()).toBe(PICTURE);
    expect(figure.querySelector(".board-image__missing")).toBeNull();
    expect(texts(part(figure, "figcaption.board-image__caption").children)).toEqual([
      IMAGE_PATH,
      formatBytes(bytes.size),
    ]);
  });

  it("shows the missing figure until the host has the bytes, and follows every change of them", async () => {
    const host = createTestHost({ images: {} });
    const board = await mount(BOARD_B, { host });
    const figure = figureOf(board);

    expect(figure.dataset.missing).toBe("true");
    expect(drawn(figure)).toBeNull();
    const missing = part(figure, ".board-image__missing[role='img']");
    expect(missing.getAttribute("aria-label")).toBe(`${IMAGE_PATH} is missing`);
    expect(texts(part(figure, ".board-image__caption").children)).toEqual([IMAGE_PATH]);

    host.setImage(IMAGE_PATH, picture());
    await expect.poll(() => drawn(figure)?.src ?? "").toMatch(/^blob:/);
    const first = present(drawn(figure), "picture").src;
    expect(figure.dataset.missing).toBe("false");
    expect(figure.querySelector(".board-image__missing")).toBeNull();
    expect(await (await fetch(first)).text()).toBe(PICTURE);

    const other = PICTURE.replace("0 0 8 6", "0 0 16 12");
    host.setImage(IMAGE_PATH, picture(other));
    await expect.poll(() => drawn(figure)?.src).not.toBe(first);
    expect(await (await fetch(present(drawn(figure), "picture").src)).text()).toBe(other);
    // the address of the bytes that went is given back
    await expect(fetch(first)).rejects.toThrow();

    host.setImage(IMAGE_PATH, undefined);
    await expect.poll(() => figure.dataset.missing).toBe("true");
    expect(drawn(figure)).toBeNull();
  });

  it("shows the missing figure on a host without images", async () => {
    const board = await mount(BOARD_B, { host: {} });
    const figure = figureOf(board);
    expect(figure.dataset.missing).toBe("true");
    expect(drawn(figure)).toBeNull();
    expect(figure.querySelector(".board-image__missing")).not.toBeNull();
  });
});

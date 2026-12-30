import { expect, type Locator, type Page } from "@playwright/test";

type Side = "left" | "right" | "top" | "bottom";
type Box = Readonly<Record<Side, number>>;

/** The shell's islands a replay's bar must not touch, in either host. */
const ISLANDS = ["menu", "palette", "primary", "zoom", "problems", "legal", "toasts"];

/** A replay, started from the menu of either host. */
export class ReplayPage {
  readonly bar: Locator;
  readonly canvas: Locator;

  constructor(
    private readonly page: Page,
    private readonly openMenu: () => Promise<Locator>,
  ) {
    this.bar = page.getByRole("group", { name: "Replay" });
    this.canvas = page.locator('.cd-shell-canvas svg[role="application"]');
  }

  async menuEntry(): Promise<Locator> {
    return (await this.openMenu()).getByRole("menuitemcheckbox", { name: "Replay story" });
  }

  async start(): Promise<void> {
    await (await this.menuEntry()).click();
    await this.bar.waitFor();
  }

  button(name: string): Locator {
    return this.bar.getByRole("button", { name });
  }

  element(id: string): Locator {
    return this.page.locator(`.djs-element[data-element-id="${id}"]`);
  }

  async expectAt(place: string): Promise<void> {
    await expect(this.bar.locator(".story-replay-readout")).toHaveText(place);
  }

  /** A pointer reaches every button of the bar: nothing of the chrome lies over one. */
  async expectReachable(): Promise<void> {
    const covered = await this.bar.getByRole("button").evaluateAll((buttons) =>
      buttons
        .filter((button) => {
          const { left, top, width, height } = button.getBoundingClientRect();
          const hit = document.elementFromPoint(left + width / 2, top + height / 2);
          return !button.contains(hit);
        })
        .map((button) => button.getAttribute("aria-label")),
    );
    expect(covered).toEqual([]);
  }

  /** The bar stands on the page, and neither an island nor the current sentence is under it. */
  async expectClear(): Promise<void> {
    const bar = await this.#boxOf(".story-replay");
    expect(bar).toBeDefined();
    const { width } = this.page.viewportSize()!;
    expect(bar!.left).toBeGreaterThanOrEqual(12);
    expect(bar!.right).toBeLessThanOrEqual(width - 12);
    for (const island of ISLANDS) {
      const box = await this.#boxOf(`[data-chrome="${island}"]`);
      if (box) expect(ReplayPage.#overlap(bar!, box), `the bar and the ${island}`).toBe(false);
    }
    const sentence = await this.#boxOf(".egon-replay-current > .djs-visual");
    expect(sentence).toBeDefined();
    expect(sentence!.left).toBeGreaterThanOrEqual(0);
    expect(sentence!.right).toBeLessThanOrEqual(width);
    expect(sentence!.top).toBeGreaterThanOrEqual(0);
    expect(sentence!.bottom).toBeLessThanOrEqual(bar!.top);
  }

  /** The box around everything visible that `selector` finds. */
  #boxOf(selector: string): Promise<Box | undefined> {
    return this.page.evaluate((query) => {
      const boxes = [...document.querySelectorAll(query)]
        .filter((element) => element.checkVisibility({ visibilityProperty: true }))
        .map((element) => element.getBoundingClientRect())
        .filter(({ width, height }) => width > 0 || height > 0);
      if (boxes.length === 0) return undefined;
      return {
        left: Math.min(...boxes.map((box) => box.left)),
        top: Math.min(...boxes.map((box) => box.top)),
        right: Math.max(...boxes.map((box) => box.right)),
        bottom: Math.max(...boxes.map((box) => box.bottom)),
      };
    }, selector);
  }

  static #overlap(one: Box, other: Box): boolean {
    return (
      one.left < other.right &&
      other.left < one.right &&
      one.top < other.bottom &&
      other.top < one.bottom
    );
  }
}

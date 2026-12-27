import { APPEARANCE_STORAGE_KEY, type Appearance, type AppearanceChoice } from "../core/index.js";
import { PaletteEntries } from "./checks.js";
import { PaletteColors } from "./palette-checks.js";
import { AppearanceCheck } from "./appearance-check.js";
import { type AppearanceFacts, MODE_ROLES, ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import type { ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { WebMenuEntries, WebModeCheck, ModeChanges } from "./web-checks.js";
import { PARK } from "./case-tools.js";

import { type WebModeFacts, WebProbes } from "./web-facts.js";
import { type KitPage } from "./kit-page.js";

/** Room for the palette's 150ms colour transition (`--cd-motion-fast`) and a frame on either side. */
const COLOR_WAIT_MS = 600;

const APPEARANCE_LABELS: Readonly<Record<AppearanceChoice, string>> = {
  system: "System",
  light: "Light",
  dark: "Dark",
};

/**
 * The reads and steps of the colour cases (the appearance and the palette's colours) on one page and
 * the shell root in it.
 */
export class ColorCasePage {
  readonly #page: KitPage;
  readonly #root: string;

  constructor(page: KitPage, root: string) {
    this.#page = page;
    this.#root = root;
  }

  static appearanceLabel(appearance: Appearance): string {
    return appearance.kontrast ? `${appearance.theme} + ${appearance.kontrast}` : appearance.theme;
  }

  async appearanceFacts(): Promise<AppearanceFacts | null> {
    const page = this.#page;
    const root = this.#root;
    const probe = () => page.inPage(ShellProbes.appearanceProbe, { root, roles: MODE_ROLES });
    await page.hover(root, "zoom-in");
    const withTooltip = await probe();
    const opened = await page.openMenuByClick(root);
    const withMenu = await probe();
    if (opened) await page.closeByEscape();
    await page.mouse.move(PARK.x, PARK.y);
    if (!withTooltip || !withMenu) return withTooltip ?? withMenu;
    const names = new Set(withTooltip.parts.map((part) => part.name));
    return {
      ...withMenu,
      parts: [...withTooltip.parts, ...withMenu.parts.filter((part) => !names.has(part.name))],
    };
  }

  /** The palette's tool colours in the current state, read until a running colour transition is done. */
  async paletteColors(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const read = async () => {
      const facts = await page.inPage(PaletteProbes.paletteColorProbe, { root });
      return facts ? new PaletteColors(facts).problems() : [];
    };
    return page.pollUntil(read, (problems) => problems.length === 0, COLOR_WAIT_MS);
  }

  /**
   * Guide §5.5: every tool entry at rest, hovered in turn, and the first tool armed by a click
   * (pressed and hovered, then pressed with the pointer away), Escape afterwards.
   */
  async paletteColorWalk(): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const problems: string[] = [];
    await page.mouse.move(PARK.x, PARK.y);
    problems.push(...(await this.paletteColors()));
    const tools = (await page.inPage(PaletteProbes.paletteEntriesProbe, { root })).filter(
      (entry) => PaletteEntries.isTool(entry) && !entry.disabled,
    );
    for (const tool of tools) {
      await page.mouse.move(tool.client.x, tool.client.y);
      problems.push(...(await this.paletteColors()));
      await page.mouse.move(PARK.x, PARK.y);
    }
    const armed =
      tools.find((tool) => tool.action === "lasso-tool") ??
      tools.find((tool) => tool.action.endsWith("-tool"));
    if (armed) {
      await page.mouse.click(armed.client.x, armed.client.y);
      await page.settle();
      const pressed = (await page.inPage(PaletteProbes.paletteEntriesProbe, { root })).find(
        (entry) => entry.action === armed.action,
      );
      if (!pressed?.pressed) {
        problems.push(
          `palette: clicking tool "${armed.action}" does not set aria-pressed="true" (guide §5.5)`,
        );
      }
      problems.push(...(await this.paletteColors()));
      await page.mouse.move(PARK.x, PARK.y);
      problems.push(...(await this.paletteColors()));
      await page.closeByEscape();
    }
    return [...new Set(problems)];
  }

  /** The web app's mode, its meta tags and the stored choice. */
  static webMode(page: KitPage): Promise<WebModeFacts> {
    return page.inPage(WebProbes.webModeProbe, { key: APPEARANCE_STORAGE_KEY });
  }

  /**
   * Guide §13.3 for a dark-capable web app: Dark, Light, then System through the Appearance group,
   * each written to `<html>`, `color-scheme`, both `theme-color`s and `localStorage` in one frame and
   * never half-dark; the theme colours are the ones the page showed under System.
   */
  async appearanceSwitchProblems<P extends PageLike>(
    harness: ShellConformanceHarness<P>,
    requested: Appearance,
  ): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const problems: string[] = [];
    const system = await ColorCasePage.webMode(page);
    const media = (scheme: string) =>
      system.themeColors.find(
        (meta) => meta.media?.replace(/\s+/g, "") === `(prefers-color-scheme:${scheme})`,
      )?.content;
    const light = media("light");
    const dark = media("dark");
    const colors = light && dark ? { light, dark } : undefined;
    for (const choice of ["dark", "light", "system"] as const) {
      const label = APPEARANCE_LABELS[choice];
      if (!(await page.openMenuByClick(root))) {
        problems.push(`menu: no visible menu trigger to choose ${label}`);
        break;
      }
      const option = await page.inPage(PageProbes.targetProbe, {
        root,
        selector: `[data-menu-id="appearance"] [data-menu-value="${choice}"]`,
      });
      if (!option) {
        problems.push(`menu: no Appearance option "${choice}" to choose (guide §13.3)`);
        await page.closeByEscape();
        break;
      }
      await page.inPage(WebProbes.watchModeProbe, null);
      await page.mouse.click(option.client.x, option.client.y);
      await page.settle();
      problems.push(
        ...new ModeChanges(await page.inPage(WebProbes.modeChangesProbe, null)).problems(label),
      );
      problems.push(
        ...new WebMenuEntries(
          (await page.inPage(ShellProbes.menuEntriesProbe, { root })) ?? [],
        ).appearanceChoiceProblems(choice),
      );
      await page.closeByEscape();
      problems.push(
        ...new WebModeCheck(await ColorCasePage.webMode(page)).problems(
          harness.themes,
          choice,
          colors,
        ),
      );
      const facts = await this.appearanceFacts();
      if (facts) {
        problems.push(
          ...new AppearanceCheck({
            facts,
            host: "web",
            requested,
            themes: harness.themes,
            webChoice: choice,
          })
            .verdict()
            .problems.map((problem) => `[chose ${label}] ${problem}`),
        );
      }
    }
    return problems;
  }
}

import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { DEFAULT_SIZES } from "./case-sizes.js";
import { DEFAULT_ROOT, GEOMETRY_TOLERANCE_PX } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { KitPage } from "./kit-page.js";

interface CardFacts {
  box: { left: number; top: number; width: number; height: number };
  texts: string[];
}

/** What the case compares: the served static card and the shell's own, both measured in the page. */
interface PrerenderedStartFacts {
  served: CardFacts | null;
  shown: CardFacts | null;
}

/**
 * The web app's prerendered start screen beside the shell's card, as the probe read them.
 */
export class PrerenderedStart {
  constructor(private readonly facts: PrerenderedStartFacts) {}

  /**
   * Runs in the page: fetches the page's own HTML as served, puts its static start screen into the
   * document with the page's sheets applied (the Open shortcut spelled for the platform, as its
   * script does), measures it beside the shell's card and takes it out again.
   */
  static async prerenderedStartProbe({ root }: { root: string }): Promise<PrerenderedStartFacts> {
    const factsOf = (card: Element | null): CardFacts | null => {
      if (!card) return null;
      const rect = card.getBoundingClientRect();
      const texts = [...card.querySelectorAll("h1, p, button, kbd")].map((element) =>
        (element.textContent ?? "").replace(/\s+/g, " ").trim(),
      );
      return {
        box: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        texts,
      };
    };
    const shown = factsOf(
      document.querySelector(root)?.querySelector('[data-chrome="empty-state"]') ?? null,
    );
    const html = await (await fetch(location.pathname + location.search)).text();
    const served = new DOMParser()
      .parseFromString(html, "text/html")
      .querySelector("[data-cd-shell-prerendered]");
    if (!served) return { served: null, shown };
    const copy = document.importNode(served, true) as HTMLElement;
    for (const script of copy.querySelectorAll("script")) script.remove();
    const agent = (navigator as Navigator & { userAgentData?: { platform?: string } })
      .userAgentData;
    if (/mac/i.test(agent?.platform || navigator.platform || "")) {
      const key = copy.querySelector("kbd[data-mac]");
      if (key) key.textContent = key.getAttribute("data-mac");
    }
    copy.style.visibility = "hidden";
    // Measured where it comes to rest, as the shell's card is: without its rise-in.
    const card = copy.querySelector<HTMLElement>('[data-chrome="empty-state"]');
    if (card) card.style.animation = "none";
    document.body.append(copy);
    const facts = factsOf(copy.querySelector('[data-chrome="empty-state"]'));
    copy.remove();
    return { served: facts, shown };
  }

  /** Where the served card differs from the shell's: a text, or its box by more than the tolerance. */
  problems(): string[] {
    const facts = this.facts;
    if (!facts.shown) return ["no start screen card after show.emptyState"];
    if (!facts.served) {
      return [
        "the served page has no static start screen (webStartMarkup in #app): a page without its script carries no heading",
      ];
    }
    const problems: string[] = [];
    const served = facts.served.texts.join(" | ");
    const shown = facts.shown.texts.join(" | ");
    if (served !== shown)
      problems.push(`the static card reads "${served}", the shell's "${shown}"`);
    for (const side of ["left", "top", "width", "height"] as const) {
      const difference = Math.abs(facts.served.box[side] - facts.shown.box[side]);
      if (difference > GEOMETRY_TOLERANCE_PX) {
        problems.push(
          `the static card's ${side} is ${Math.round(facts.served.box[side])}px, the shell's ${Math.round(facts.shown.box[side])}px: the card moves when the shell mounts`,
        );
      }
    }
    return problems;
  }
}

/**
 * Web host, after `show.emptyState` at every size: the static start screen the served page carries
 * reads as the shell's card does and stands in its box (±1px), so the card does not move when the
 * shell takes over. Skipped with `hook: "emptyState"` without the hook, unless `absent` lists it.
 * Other hosts have no start screen and pass with nothing to verify.
 */
export const prerenderedStartCase: ShellConformanceCase = {
  name: "prerenderedStart",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    if (harness.host !== "web" || harness.absent?.includes("emptyState")) return undefined;
    const show = harness.show?.emptyState;
    if (!show) {
      return {
        skipped: [
          {
            hook: "emptyState",
            reason:
              "harness.show.emptyState is undefined: the static start screen was not compared with the shell's",
          },
        ],
      };
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const problems: string[] = [];
    for (const size of harness.sizes ?? DEFAULT_SIZES) {
      await harness.open(page.raw, { size, requested: LIGHT });
      await show(page.raw);
      await page.settle();
      const facts = await page.inPage(PrerenderedStart.prerenderedStartProbe, { root });
      problems.push(
        ...new PrerenderedStart(facts)
          .problems()
          .map((problem) => `[${size.width} × ${size.height}] ${problem}`),
      );
    }
    return new CaseOutcome("prerenderedStart", harness.host).finish(problems, []);
  },
};

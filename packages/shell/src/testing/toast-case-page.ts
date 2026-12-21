import { TOAST_DURATION_MS, type ToastStatus } from "../core/index.js";
import { PARK } from "./case-tools.js";
import { BoxComparison } from "./geometry.js";
import { measureChrome, MeasuredChrome } from "./measured-chrome.js";
import type { ShellConformanceHarness, ToastFixture } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";

import {
  LiveRegions,
  ToastCheck,
  ToastList,
  ToastTimings,
  type ToastTiming,
} from "./toast-checks.js";
import { WebProbes } from "./web-facts.js";
import { type ToastsFacts, ToastProbes } from "./toast-facts.js";
import { type KitPage } from "./kit-page.js";

/** Room after a toast's lifetime for its 250ms exit and a frame on either side. */
const TOAST_MARGIN_MS = 900;

/** A toast's resumed time after hover or focus is at least this (API.md, Toasts). */
const TOAST_RESUME_MS = 1500;

/** How long a toast's text may take to reach its live region. */
const TOAST_ANNOUNCE_WAIT_MS = 1000;

const TOAST_STATUSES: readonly ToastStatus[] = ["success", "info", "warning", "danger"];

/** The arguments of `presentAt`. */
interface PresenceRead {
  readonly page: KitPage;
  readonly root: string;
  readonly since: number;
  readonly ms: number;
  readonly texts: readonly string[];
}

/**
 * The reads and steps of the toasts case on one page and the shell root in it.
 */
export class ToastCasePage<P extends PageLike = PageLike> {
  readonly #page: KitPage<P>;
  readonly #root: string;

  constructor(page: KitPage<P>, root: string) {
    this.#page = page;
    this.#root = root;
  }

  // ---- toasts ----
  toasts(): Promise<ToastsFacts | null> {
    const page = this.#page;
    const root = this.#root;
    return page.inPage(ToastProbes.toastsProbe, { root });
  }

  /**
   * Clicks the Close button of every visible toast, oldest first, and parks the pointer away from the
   * stack: a toast appearing under it would be hovered, which pauses and protects it.
   */
  async dismissAll(): Promise<void> {
    const page = this.#page;
    for (let attempt = 0; attempt < 6; attempt++) {
      const close = (await this.toasts())?.toasts[0]?.buttons.at(-1);
      if (!close) break;
      await page.mouse.click(close.client.x, close.client.y);
      await page.settle();
    }
    await page.mouse.move(PARK.x, PARK.y);
  }

  /** Waits until `ms` after `since` (Node's clock), then reads which of `texts` are shown. */
  static async #presentAt({ page, root, since, ms, texts }: PresenceRead): Promise<Set<string>> {
    const wait = since + ms - Date.now();
    if (wait > 0) await page.waitForTimeout(wait);
    await page.settle();
    const shown = (await new ToastCasePage(page, root).toasts())?.toasts ?? [];
    return new Set(texts.filter((text) => shown.some((toast) => toast.text.includes(text))));
  }

  async toastAnatomy(
    show: (page: P, toast: ToastFixture) => Promise<void>,
    lang: string,
  ): Promise<string[]> {
    const page = this.#page;
    const problems: string[] = [];
    // Read before any toast of the case: a region that only comes with its first text is too late.
    const before = (await this.toasts())?.live ?? [];
    for (const status of TOAST_STATUSES) {
      const text = `Conformance: a ${status} toast`;
      await show(page.raw, { status, text });
      await page.settle();
      const shown = await this.toasts();
      const toast = shown?.toasts.find((candidate) => candidate.text.includes(text));
      if (!toast) {
        problems.push(`toasts: show.toast with a ${status} toast shows nothing`);
        continue;
      }
      if (shown?.stack)
        problems.push(...new ToastCheck(toast).widthProblems(status, shown.stack.box.width));
      const persistent = new LiveRegions(before).forStatus(status) !== undefined;
      const reached = (facts: ToastsFacts | null): boolean =>
        new LiveRegions(facts?.live ?? []).forStatus(status)?.text.includes(text) ?? false;
      const announced =
        persistent &&
        reached(await page.pollUntil(() => this.toasts(), reached, TOAST_ANNOUNCE_WAIT_MS));
      problems.push(
        ...new ToastCheck(toast).anatomyProblems(status, lang, { persistent, announced }),
      );
      const close = toast.buttons.at(-1);
      if (close) {
        await page.mouse.click(close.client.x, close.client.y);
        await page.mouse.move(PARK.x, PARK.y);
        await page.settle();
        const still = (await this.toasts())?.toasts.some((candidate) =>
          candidate.text.includes(text),
        );
        if (still) problems.push(`toasts: Close does not close the ${status} toast`);
      }
    }
    await this.dismissAll();
    return problems;
  }

  async toastStack(show: (page: P, toast: ToastFixture) => Promise<void>): Promise<string[]> {
    const page = this.#page;
    const texts = ["A", "B", "C", "D"].map((letter) => `Conformance: stacked ${letter}`);
    const [first, second, third, fourth] = texts as [string, string, string, string];
    await show(page.raw, { status: "info", text: first, actionLabel: "Undo" });
    for (const text of [second, third, fourth]) await show(page.raw, { status: "success", text });
    await page.settle();
    const problems = new ToastList((await this.toasts())?.toasts ?? []).stackProblems(texts, [
      first,
      third,
      fourth,
    ]);
    await show(page.raw, { status: "success", text: third });
    await page.settle();
    problems.push(...new ToastList((await this.toasts())?.toasts ?? []).repeatedProblems(third));
    await this.dismissAll();
    return problems;
  }

  async toastTiming(show: (page: P, toast: ToastFixture) => Promise<void>): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const lifetime = TOAST_DURATION_MS.success;
    const plain = "Conformance: a plain toast";
    const hovered = "Conformance: a hovered toast";
    const focused = "Conformance: a focused toast";
    const texts = [plain, hovered, focused];
    for (const text of texts) await show(page.raw, { status: "success", text });
    const shownAt = Date.now();
    await page.settle();
    const target = (await this.toasts())?.toasts.find((toast) => toast.text.includes(hovered));
    if (target) await page.mouse.move(target.client.x, target.client.y);
    const focusTarget = (await this.toasts())?.toasts.find((toast) => toast.text.includes(focused));
    const closeName = focusTarget?.buttons.at(-1)?.name ?? "";
    await page.inPage(ToastProbes.focusToastButtonProbe, { root, text: focused, name: closeName });

    const timings: ToastTiming[] = [];
    const record = (
      shown: Set<string>,
      after: number,
      expect: Array<[string, ToastTiming["expectation"], ToastTiming["condition"]]>,
    ) => {
      for (const [text, expectation, condition] of expect) {
        timings.push({ text, expectation, after, present: shown.has(text), condition });
      }
    };
    const early = lifetime - 800;
    record(
      await ToastCasePage.#presentAt({ page, root, since: shownAt, ms: early, texts }),
      early,
      [[plain, "present", "plain"]],
    );
    const late = lifetime + TOAST_MARGIN_MS;
    record(await ToastCasePage.#presentAt({ page, root, since: shownAt, ms: late, texts }), late, [
      [plain, "gone", "plain"],
      [hovered, "present", "hovered"],
      [focused, "present", "focused"],
    ]);

    await page.mouse.move(PARK.x, PARK.y);
    await page.inPage(WebProbes.blurProbe, null);
    const leftAt = Date.now();
    const resumed = TOAST_RESUME_MS - 500;
    record(
      await ToastCasePage.#presentAt({ page, root, since: leftAt, ms: resumed, texts }),
      resumed,
      [
        [hovered, "present", "resumed"],
        [focused, "present", "resumed"],
      ],
    );
    const gone = lifetime + TOAST_MARGIN_MS;
    record(await ToastCasePage.#presentAt({ page, root, since: leftAt, ms: gone, texts }), gone, [
      [hovered, "gone", "resumed"],
      [focused, "gone", "resumed"],
    ]);

    const action = "Conformance: a toast with an action";
    await show(page.raw, { status: "info", text: action, actionLabel: "Undo" });
    const actionAt = Date.now();
    const actionWait = TOAST_DURATION_MS.info + TOAST_MARGIN_MS;
    record(
      await ToastCasePage.#presentAt({
        page,
        root,
        since: actionAt,
        ms: actionWait,
        texts: [action],
      }),
      actionWait,
      [[action, "present", "action"]],
    );
    await this.dismissAll();
    return new ToastTimings(timings).problems();
  }

  /**
   * Web host: a toast shown while a `showModal()` dialog is open stays above it (API.md, Toasts): the
   * stack, already shown for an earlier toast, is shown again in the top layer, above the dialog.
   * A modal dialog makes everything outside it inert, so the kit reads the popover's toggles instead
   * of hit-testing the toast.
   */
  async toastAboveModal(show: (page: P, toast: ToastFixture) => Promise<void>): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const before = "Conformance: a toast before the dialog";
    const text = "Conformance: a toast above the dialog";
    await show(page.raw, { status: "info", text: before, actionLabel: "Undo" });
    await page.settle();
    const problems: string[] = [];
    if ((await this.toasts())?.stack?.popover !== "manual") {
      problems.push(
        'toasts: the web app\'s stack is no popover="manual"; it stays above a showModal() dialog only in the top layer (API.md, Toasts)',
      );
    } else if (await page.inPage(ToastProbes.watchToastStackProbe, { root })) {
      if (await page.inPage(ToastProbes.showModalProbe, null)) {
        await show(page.raw, { status: "success", text });
        await page.settle();
        const shown =
          (await this.toasts())?.toasts.some((toast) => toast.text.includes(text)) ?? false;
        const { toggles, open } = await page.inPage(ToastProbes.toastStackTogglesProbe, { root });
        if (!shown)
          problems.push("toasts: show.toast with a showModal() dialog open shows nothing");
        else if (!open || toggles.at(-1) !== "open") {
          problems.push(
            "toasts: a toast shown with a showModal() dialog open does not raise the stack above it; the stack is shown again with every toast (API.md, Toasts)",
          );
        }
      }
    }
    await page.inPage(PageProbes.removeInjectedProbe, null);
    await page.settle();
    await this.dismissAll();
    return problems;
  }

  /**
   * Guide §8 (design system 1.15.0): the stack rises only where the centred column of its widest card
   * would come closer than 8px to the zoom panel, the legal line or the pill. Measured with a toast
   * that stays, at the two widths of `toastLiftProbes`.
   */
  async toastLift(
    harness: ShellConformanceHarness<P>,
    show: (page: P, toast: ToastFixture) => Promise<void>,
  ): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    await show(page.raw, {
      status: "info",
      text: "Conformance: the stack's lift",
      actionLabel: "Undo",
    });
    await page.settle();
    const measured = await measureChrome(page, root);
    const viewport = await page.inPage(WebProbes.viewportProbe, null);
    const frameWidth = viewport.width - measured.container.width;
    const problems: string[] = [];
    for (const probe of MeasuredChrome.of(measured).toastLiftProbes()) {
      await page.setViewportSize({ width: probe.width + frameWidth, height: viewport.height });
      await page.settle();
      const measurement = await measureChrome(page, root);
      const stack = measurement.islands.toasts;
      const bottom = MeasuredChrome.of(measurement).expectations(harness.host).boxes.toasts?.bottom;
      if (!stack || bottom === undefined) continue;
      problems.push(
        ...new BoxComparison(stack, measurement.container)
          .mismatches({ name: "toasts", expected: { bottom } })
          .map(
            (problem) =>
              `[${Math.round(measurement.container.width)}px wide, the widest card ${probe.distance}px beside the bottom row] ${problem}`,
          ),
      );
    }
    await page.setViewportSize(viewport);
    await page.settle();
    await this.dismissAll();
    return problems;
  }
}

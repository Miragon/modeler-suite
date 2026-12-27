import { MAX_TOASTS, defaultMessages, type ToastStatus } from "../core/index.js";
import { GEOMETRY_TOLERANCE_PX } from "./geometry.js";
import type { LiveRegionFacts, ToastFacts } from "./toast-facts.js";
import { PageLanguage } from "./web-checks.js";

/**
 * The live regions that announce toasts.
 */
export class LiveRegions {
  readonly #regions: readonly LiveRegionFacts[];

  constructor(regions: readonly LiveRegionFacts[]) {
    this.#regions = regions;
  }

  /**
   * The live region a toast of `status` is announced through (guide §8, §12): `role="alert"` for
   * errors, `role="status"` (`aria-live="polite"`) otherwise.
   */
  forStatus(status: ToastStatus): LiveRegionFacts | undefined {
    const regions = this.#regions;
    const role = status === "danger" ? "alert" : "status";
    return regions.find((region) => region.role === role);
  }
}

/**
 * One toast as it shows.
 */
export class ToastCheck {
  readonly #toast: ToastFacts;

  constructor(toast: ToastFacts) {
    this.#toast = toast;
  }

  /*
   * The judgements of the web column (0.2), as pure functions of what the probes in toast-facts.ts saw.
   * Each returns readable problems (empty = conforming).
   */
  static #round(value: number): number {
    return Math.round(value * 10) / 10;
  }

  /**
   * Guide §8, §12: announced through a persistent `role="alert"` (errors) or `role="status"` live
   * region, the card itself without a live role (it would be read twice); Close named "Close".
   */
  anatomyProblems(status: ToastStatus, lang: string, announcement: ToastAnnouncement): string[] {
    const toast = this.#toast;
    const problems: string[] = [];
    const role = status === "danger" ? "alert" : "status";
    if (!announcement.persistent) {
      problems.push(
        `toasts: no role="${role}" live region in the root before the first toast; a live region created together with its text is often not announced (guide §8, §12)`,
      );
    } else if (!announcement.announced) {
      problems.push(
        `toasts: the ${status} toast's text never reaches the role="${role}" live region (guide §8, §12)`,
      );
    }
    if (toast.role === "status" || toast.role === "alert") {
      problems.push(
        `toasts: the ${status} toast's card carries role="${toast.role}"; the live region announces it, so a live card is read twice`,
      );
    }
    const close = toast.buttons.at(-1);
    if (!close || close.text !== "") {
      problems.push(`toasts: the ${status} toast has no Close icon button at its end (guide §8)`);
    } else if (!close.name) {
      problems.push(`toasts: the ${status} toast's Close button has no accessible name`);
    } else if (new PageLanguage(lang).speaksEnglish() && close.name !== defaultMessages.close) {
      problems.push(
        `toasts: the Close button is named "${close.name}", expected "${defaultMessages.close}" (guide §8)`,
      );
    }
    if (toast.box.height < 40 - GEOMETRY_TOLERANCE_PX) {
      problems.push(
        `toasts: the ${status} toast is ${ToastCheck.#round(toast.box.height)}px high, at least 40px (guide §8)`,
      );
    }
    return problems;
  }

  /**
   * Guide §8 (design system 1.15.0): a card is as wide as its content, at most the stack's
   * `min(480px, 100% − 24px)`, so a short toast stays short and the stack rises only for wide cards.
   */
  widthProblems(status: ToastStatus, stackWidth: number): string[] {
    const toast = this.#toast;
    const expected = Math.min(toast.contentWidth, stackWidth);
    if (Math.abs(toast.box.width - expected) <= GEOMETRY_TOLERANCE_PX + 1e-6) return [];
    return [
      `toasts: the ${status} toast's card is ${ToastCheck.#round(toast.box.width)}px wide for ${ToastCheck.#round(toast.contentWidth)}px of content; a card is as wide as its content, at most the stack's ${ToastCheck.#round(stackWidth)}px (guide §8)`,
    ];
  }
}

/**
 * The toasts that show at once.
 */
export class ToastList {
  readonly #toasts: readonly ToastFacts[];

  constructor(toasts: readonly ToastFacts[]) {
    this.#toasts = toasts;
  }

  /** Texts of the visible toasts that contain one of `texts`, in stack order. */
  shown(texts: readonly string[]): string[] {
    const toasts = this.#toasts;
    return toasts.flatMap((toast) => texts.filter((text) => toast.text.includes(text)));
  }

  /**
   * The stack after `shown` toasts in this order (the first with an action): at most `MAX_TOASTS`,
   * the oldest without an action evicted, the newest at the bottom, a repeated text not stacked.
   */
  stackProblems(shown: readonly string[], expected: readonly string[]): string[] {
    const toasts = this.#toasts;
    const problems: string[] = [];
    const present = this.shown(shown);
    if (toasts.length > MAX_TOASTS)
      problems.push(`toasts: ${toasts.length} toasts at once, at most ${MAX_TOASTS} (guide §8)`);
    if (present.join("\u0000") !== expected.join("\u0000")) {
      problems.push(
        `toasts: after ${shown.length} toasts the stack shows ${present.map((text) => `"${text}"`).join(", ") || "none"}; expected ${expected.map((text) => `"${text}"`).join(", ")} (at most ${MAX_TOASTS}, the oldest without an action leaves, guide §8)`,
      );
    }
    const tops = toasts
      .filter((toast) => shown.some((text) => toast.text.includes(text)))
      .map((toast) => toast.box.top);
    if (tops.some((top, index) => index > 0 && top < tops[index - 1]!)) {
      problems.push("toasts: the newest toast is not at the bottom of the stack (guide §8)");
    }
    return problems;
  }

  /** A repeated request (status and text) restarts the shown toast instead of stacking a second. */
  repeatedProblems(text: string): string[] {
    const toasts = this.#toasts;
    const count = toasts.filter((toast) => toast.text.includes(text)).length;
    return count > 1
      ? [
          `toasts: a repeated "${text}" stacks ${count} toasts; it restarts the shown one (API.md, Toasts)`,
        ]
      : [];
  }
}

/**
 * How long each toast stayed.
 */
export class ToastTimings {
  readonly #timings: readonly ToastTiming[];

  constructor(timings: readonly ToastTiming[]) {
    this.#timings = timings;
  }

  /** Guide §8: closing after `toastLifetime` unless hovered or focused; a toast with an action never. */
  problems(): string[] {
    const timings = this.#timings;
    return timings.flatMap((timing) => {
      const since =
        timing.condition === "resumed"
          ? "after the pointer and the focus left it"
          : "after it appeared";
      if (timing.expectation === "present" && !timing.present) {
        return [
          `toasts: "${timing.text}" closed within ${timing.after}ms ${since}; ${TOAST_RULES[timing.condition]} (guide §8)`,
        ];
      }
      if (timing.expectation === "gone" && timing.present) {
        return [
          `toasts: "${timing.text}" is still there ${timing.after}ms ${since}; it closes after its lifetime (guide §8)`,
        ];
      }
      return [];
    });
  }
}

/** How a toast reached screen readers: its live region existed before it, and its text arrived there. */
export interface ToastAnnouncement {
  /** A live region of the toast's role was rendered in the root before the first toast. */
  persistent: boolean;
  /** The toast's text arrived in that region. */
  announced: boolean;
}

export interface ToastTiming {
  text: string;
  expectation: "present" | "gone";
  /** Milliseconds since it appeared, or since pointer and focus left it (`resumed`). */
  after: number;
  present: boolean;
  condition: ToastCondition;
}

const TOAST_RULES: Readonly<Record<ToastCondition, string>> = {
  plain: "it stays for its lifetime",
  hovered: "hover pauses its time",
  focused: "focus pauses its time",
  resumed: "it resumes with at least 1.5s left",
  action: "a toast with an action never closes by itself",
};

/** How the kit treated a toast before it looked at it again. */
type ToastCondition = "plain" | "hovered" | "focused" | "resumed" | "action";

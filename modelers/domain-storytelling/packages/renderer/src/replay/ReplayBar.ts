import type { FreeAreaInsets } from "@miragon/modeler-api";
import { ChromeElement } from "@miragon/modeler-diagram-js";
import type { CollaborativeExtensions } from "egon-core/collaborative";
import type { ReplayTooltips } from "./replay-chrome.js";
import { REPLAY_ICONS } from "./replay-icons.js";
import type { ReplayControls } from "./ReplayKeys.js";

export type ReplayState = ReturnType<CollaborativeExtensions["getReplayState"]>;

interface ReplayButton {
  readonly label: string;
  readonly icon: string;
  readonly key: { readonly chip: string; readonly name: string } | undefined;
  onPress(): void;
}

/**
 * The bar of a running replay (guide §5.3): back, where the replay stands, on, the groups where the
 * story has some, and the way out. It stands in the middle of the free area's lower edge, so the
 * palette, the zoom panel, the toasts and what a host puts in its bottom row stay clear of it at
 * every width.
 */
export class ReplayBar {
  readonly element: HTMLElement;
  readonly #readout = ChromeElement.of("span", "story-replay-readout");
  readonly #previous: HTMLButtonElement;
  readonly #next: HTMLButtonElement;
  readonly #groups: HTMLButtonElement;
  readonly #tooltips: ReplayTooltips;
  readonly #detachTooltips: (() => void)[] = [];

  constructor(controls: ReplayControls, tooltips: ReplayTooltips) {
    this.#tooltips = tooltips;
    this.element = ChromeElement.of("div", "story-replay");
    this.element.setAttribute("role", "group");
    this.element.setAttribute("aria-label", "Replay");
    this.#previous = this.#button({
      label: "Previous sentence",
      icon: REPLAY_ICONS.previous,
      key: { chip: "←", name: "ArrowLeft" },
      onPress: () => controls.previous(),
    });
    this.#next = this.#button({
      label: "Next sentence",
      icon: REPLAY_ICONS.next,
      key: { chip: "→", name: "ArrowRight" },
      onPress: () => controls.next(),
    });
    this.#groups = this.#button({
      label: "Show groups",
      icon: REPLAY_ICONS.groups,
      key: undefined,
      onPress: () => controls.showGroups(this.#groups.getAttribute("aria-pressed") !== "true"),
    });
    const exit = this.#button({
      label: "Exit replay",
      icon: REPLAY_ICONS.exit,
      key: { chip: "Esc", name: "Escape" },
      onPress: () => controls.exit(),
    });
    this.element.append(
      this.#previous,
      this.#readout,
      this.#next,
      ReplayBar.#separator(),
      this.#groups,
      exit,
    );
  }

  hasFocus(): boolean {
    return this.element.matches(":focus-within");
  }

  focus(): void {
    this.#next.focus({ preventScroll: true });
  }

  /** A button at its end stays focusable, so the keyboard keeps its place. */
  show({ stepIndex, stepCount, hasGroups, showGroups }: ReplayState): void {
    const step = (stepIndex ?? 0) + 1;
    this.#readout.textContent = `${step} of ${stepCount}`;
    this.#previous.setAttribute("aria-disabled", String(step <= 1));
    this.#next.setAttribute("aria-disabled", String(step >= stepCount));
    this.#groups.hidden = !hasGroups;
    this.#groups.setAttribute("aria-pressed", String(showGroups));
  }

  place({ left, right, bottom }: FreeAreaInsets): void {
    Object.assign(this.element.style, {
      left: `${left}px`,
      right: `${right}px`,
      bottom: `${bottom}px`,
    });
  }

  remove(): void {
    for (const detach of this.#detachTooltips.splice(0)) detach();
    this.element.remove();
  }

  #button({ label, icon, key, onPress }: ReplayButton): HTMLButtonElement {
    const button = ChromeElement.of("button", "story-replay-button");
    button.type = "button";
    button.setAttribute("aria-label", label);
    if (key) button.setAttribute("aria-keyshortcuts", key.name);
    button.innerHTML = icon;
    button.addEventListener("click", () => {
      // Safari gives a clicked button no focus, which the replay's keys and its end rely on.
      if (document.activeElement !== button) button.focus({ preventScroll: true });
      if (button.getAttribute("aria-disabled") !== "true") onPress();
    });
    this.#detachTooltips.push(
      this.#tooltips.attach(button, { label, ...(key ? { shortcut: key.chip } : {}) }),
    );
    return button;
  }

  static #separator(): HTMLElement {
    const separator = ChromeElement.of("span", "story-replay-separator");
    separator.setAttribute("aria-hidden", "true");
    return separator;
  }
}

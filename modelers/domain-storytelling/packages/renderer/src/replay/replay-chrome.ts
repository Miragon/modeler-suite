import type { FreeAreaInsets } from "@miragon/modeler-api";

/** The host's chrome around a replay: a `@miragon/modeler-shell` handle fits structurally. */
export interface ReplayChrome {
  /** What holds the chrome's islands: the replay's bar keeps clear of the toasts in it. */
  readonly root: HTMLElement;
  /** What the chrome covers of the canvas right now, in px from each side. */
  fitInsets(): FreeAreaInsets;
  /** The menu the replay was started from; it closes, since the replay's bar takes the focus. */
  readonly menu: { close(): void };
  readonly tooltip: ReplayTooltips;
}

export interface ReplayTooltips {
  /** Names `control` on hover and focus; returns the way to take the tooltip away again. */
  attach(
    control: HTMLElement,
    content: { readonly label: string; readonly shortcut?: string },
  ): () => void;
}

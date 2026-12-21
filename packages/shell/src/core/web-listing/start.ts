import { ariaKeyShortcutsFromLabel, commandKeyLabel } from "../keymap.js";
import { resolveMessages, type ShellMessageOverrides } from "../messages.js";
import { ListingMarkup } from "./listing.js";

/** The marker in `index.html`'s `#app` that the static start screen of `webStartMarkup` replaces. */
export const START_MARKER = "<!-- miragon-start -->";

/** The attribute of the static start screen's wrapper; `mountShell` removes the wrapper. */
export const PRERENDERED_ATTRIBUTE = "data-cd-shell-prerendered";

/** What the web app hands `mountShell` as `emptyState`, as far as it shows on the card. */
export interface WebStartOptions {
  title: string;
  text: string;
  /** The address of the official Miragon icon. */
  komet: string;
  /** Whether the card offers "Show example" (`emptyState.onShowExample`). */
  showExample: boolean;
  /** Whether the app has a drop zone (`dropZone`): only then does the hint speak of dropping. */
  dropZone: boolean;
  /** `emptyState.dropHint`; default the shell's message. */
  dropHint?: string | undefined;
  /**
   * The File group's "Open…", which the hint offers as a link; `shortcut` when its shortcut is
   * `commandKeyLabel("O", …)`. Absent without "Open…".
   */
  openFile?: { shortcut: boolean } | undefined;
  /**
   * The `localStorage` keys under which the app keeps a document it restores over the start
   * screen; a stored value hides the static card, as a document link does.
   */
  storedDocumentKeys?: readonly string[] | undefined;
  messages?: ShellMessageOverrides | undefined;
}

/**
 * The web start screen as static HTML for `index.html`'s `#app`, so a page without its script
 * already carries the app's heading and text: the card `createEmptyState` builds (guide §8), with
 * the same classes, texts and order, inside a wrapper `.cd-shell[data-cd-shell-prerendered]` that
 * the shell's sheet fixes to the viewport, where the mounted root stands. `mountShell` removes the
 * wrapper, its script included, and shows its own card in the same place. The script runs before
 * the first paint: it hides the card when the address holds a document (`#…=`) or the app has one stored,
 * and puts the Open shortcut in the platform's spelling (⌘O on a Mac, Ctrl+O elsewhere).
 */
export function webStartMarkup(options: WebStartOptions): string {
  const messages = resolveMessages(options.messages);
  const titleId = "cd-shell-prerendered-title";
  const button = (variant: "primary" | "ghost", label: string): string =>
    `<button type="button" class="cd-shell-button" data-variant="${variant}">${ListingMarkup.escapeHtml(label)}</button>`;
  const otherKey = commandKeyLabel("O", "other", messages.keyNames);
  const macKey = commandKeyLabel("O", "mac", messages.keyNames);
  const withShortcut = options.openFile?.shortcut === true;
  const keyAttributes = withShortcut
    ? ` aria-keyshortcuts="${ListingMarkup.escapeHtml(ariaKeyShortcutsFromLabel(otherKey) ?? "")}" data-mac-keyshortcuts="${ListingMarkup.escapeHtml(ariaKeyShortcutsFromLabel(macKey) ?? "")}"`
    : "";
  const chip = withShortcut
    ? ` <kbd class="cd-shell-empty-state-key" aria-hidden="true" data-mac="${ListingMarkup.escapeHtml(macKey)}">${ListingMarkup.escapeHtml(otherKey)}</kbd>`
    : "";
  const openItem = options.openFile
    ? `<span class="cd-shell-empty-state-open-item"><button type="button" class="cd-shell-empty-state-open"${keyAttributes}>${ListingMarkup.escapeHtml(messages.openFileLink)}</button>${chip}</span>`
    : "";
  const dropHint = options.dropZone
    ? ListingMarkup.escapeHtml(options.dropHint ?? messages.dropHint)
    : "";
  const separator = dropHint && openItem ? ` <span aria-hidden="true">·</span> ` : "";
  const hint = `${dropHint}${separator}${openItem}`;
  return [
    `<div class="cd-shell" data-cd-shell-host="web" ${PRERENDERED_ATTRIBUTE}>`,
    `<section class="cd-shell-empty-state" data-chrome="empty-state" aria-labelledby="${titleId}">`,
    `<img class="cd-shell-empty-state-mark" src="${ListingMarkup.escapeHtml(options.komet)}" width="64" height="64" alt="" draggable="false">`,
    `<h1 class="cd-shell-empty-state-title" id="${titleId}">${ListingMarkup.escapeHtml(options.title)}</h1>`,
    `<p class="cd-shell-empty-state-text">${ListingMarkup.escapeHtml(options.text)}</p>`,
    `<div class="cd-shell-empty-state-actions">${button("primary", messages.newDiagram)}${options.showExample ? button("ghost", messages.showExample) : ""}</div>`,
    ...(hint ? [`<p class="cd-shell-empty-state-hint">${hint}</p>`] : []),
    `</section>`,
    `<script>\n${webStartScript(options.storedDocumentKeys ?? [])}\n</script>`,
    `</div>`,
  ].join("\n");
}

/**
 * The body of the inline script after the static start screen: plain ES5, so it runs before the
 * first paint. It hides the card for a document in the address or in storage (read inside
 * `try`/`catch`) and spells the Open shortcut for a Mac, by the platform `detectPlatform` reads.
 */
export function webStartScript(storedDocumentKeys: readonly string[]): string {
  return [
    "(function () {",
    `  var start = document.querySelector("[${PRERENDERED_ATTRIBUTE}]");`,
    "  if (!start) return;",
    `  var stored = false;`,
    "  try {",
    `    var keys = ${JSON.stringify(storedDocumentKeys).replace(/</g, "\\u003c")};`,
    "    for (var index = 0; index < keys.length; index++) {",
    "      if (window.localStorage.getItem(keys[index]) !== null) stored = true;",
    "    }",
    "  } catch (error) {}",
    `  if (stored || /=/.test(location.hash)) start.hidden = true;`,
    "  var agent = navigator.userAgentData;",
    `  var platform = (agent && agent.platform) || navigator.platform || "";`,
    "  if (!/mac/i.test(platform)) return;",
    `  var key = start.querySelector("kbd[data-mac]");`,
    `  if (key) key.textContent = key.getAttribute("data-mac");`,
    `  var open = start.querySelector("[data-mac-keyshortcuts]");`,
    `  if (open) open.setAttribute("aria-keyshortcuts", open.getAttribute("data-mac-keyshortcuts"));`,
    "})();",
  ].join("\n");
}

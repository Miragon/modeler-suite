import { BASE_CASES } from "./cases.js";
import { WEB_CASES } from "./web-cases.js";
import type { ShellConformanceCase, ShellConformanceHarness, ShellSkip } from "./harness.js";
import type { PageLike } from "./page.js";

/**
 * The cases: `geometry` (every `data-chrome` island ±1px, per host and breakpoint), `legendStart`
 * (without a stored state the legend starts closed at 390 × 844, 441 × 900 and 1280 × 900), `aria`
 * (roles, names, `aria-expanded`/`-controls`/`-keyshortcuts`/`-disabled`, DOM order, no positive
 * tabindex), `keys` (each chrome key acts exactly once; in the IDE host a `keydown` listener on
 * `window` never fires for a handled key; unmodified `+`/`-` never zoom; select all acts on the
 * canvas only), `focusHandBack` (a pointer click on a zoom control, a palette tool, a File or Model
 * action without a dialog or, in the web host, the primary action leaves the focus on the canvas;
 * Enter and Space on zoom in and on the primary action leave it on the button, Enter on that menu
 * entry returns it to the trigger), `create` (Enter on the first creating palette entry places one
 * selected element in the free rectangle and focuses the canvas), `paletteDrag` (the pointer drags
 * the first creating palette entry to an empty spot of the free rectangle: one element lies under
 * the drop point, or in the free rectangle where `firstElement` is `"slot"`, and the document
 * changes),
 * `emptyFile` (each empty document of `documents` opens at 100 %, or fitted to a plot that always
 * counts, with the empty-file hint in the middle of the free rectangle and no invalid-file state;
 * the first element takes the hint away without moving the view, deleting it brings the hint back;
 * `appearance` runs on every document of `documents` too),
 * `labelEditor` (the shell's zoom, fit and refit never commit an open label editor, contract L5,
 * and leave it open with the typed text, which L5 recommends and the shell kit requires),
 * `readOnly` (the invalid-file lock of guide §13.5), `appearance` (dark requested from a light-only
 * modeler: nothing turns dark, `color-scheme` light everywhere, the canvas surround and the
 * palette's tool colours from the roles; the web app's mode and its Appearance group),
 * `reducedMotion` (under `prefers-reduced-motion` and VS Code's reduce motion nothing moves and an
 * explicit fit jumps), `forcedColors` (under `forced-colors: active` islands, dropdown and the
 * modeler's dialogs keep their border, the pressed tool, the focus and the status box their marks),
 * `overlayLayers` (what stays on the canvas lies at `z-index` 100 or below, under the palette; only a
 * popup that closes on a pan or zoom covers it), `shortcutsDialog` (0.7: `shell.showShortcutsDialog`
 * through the harness's hook is the modal dialog of guide §8 in normal and high contrast and under
 * forced colours, its View group starts with the chrome's keys as their tooltips show them, the
 * focus stays inside, the zoom keys rest, and Escape, Close and the backdrop close it and return the
 * focus to the menu trigger), `csp` (the IDE host's production bundle under
 * `renderWebviewHtml`'s CSP: no violation, no error and the shell's fonts from files after a walk
 * over tooltip, context pad, label editor, menu and zoom) and `cleanup` (after `destroy` no shell
 * element, class, attribute or key handling remains); then the web
 * column's `webChrome`, `emptyState`, `toasts`, `problemsList` and `dropZone`, which assert in the
 * other hosts that nothing of them shows.
 */
export function shellConformanceCases(): ShellConformanceCase[] {
  return [...BASE_CASES, ...WEB_CASES];
}

/** Playwright's `test` (or any runner whose body receives `{ page }`). */
export type ShellConformanceTest<P extends PageLike = PageLike> = (
  name: string,
  body: (fixtures: { page: P }) => Promise<void>,
) => unknown;

export interface RegisterShellConformanceOptions {
  /** Default: `console.warn`, one line per case with its skips joined by "; ". */
  onSkip?: ((caseName: string, skips: readonly ShellSkip[]) => void) | undefined;
}

/** Registers every case as `shell conformance: <name>`. */
export function registerShellConformance<P extends PageLike>(
  harness: ShellConformanceHarness<P>,
  test: ShellConformanceTest<P>,
  options: RegisterShellConformanceOptions = {},
): void {
  const onSkip =
    options.onSkip ??
    ((caseName: string, skips: readonly ShellSkip[]) => {
      console.warn(
        `@miragon/modeler-shell conformance: SKIPPED "${caseName}" (${harness.host} host): ${skips.map((skip) => skip.reason).join("; ")}`,
      );
    });
  for (const conformanceCase of shellConformanceCases()) {
    test(`shell conformance: ${conformanceCase.name}`, async ({ page }) => {
      const outcome = await conformanceCase.run(page, harness);
      if (outcome?.skipped && outcome.skipped.length > 0)
        onSkip(conformanceCase.name, outcome.skipped);
    });
  }
}

import {
  FIT_ANIMATION_MS,
  INVALID_STATUS_DELAY_MS,
  type ShellHost,
  type Size,
} from "../core/index.js";
import { HOVER_MARGIN_MS, LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes, DEFAULT_SIZES } from "./case-sizes.js";
import { PaletteEntries } from "./checks.js";
import {
  EMPTY_DOCUMENTS,
  EmptyDocuments,
  EmptyView,
  EmptyHint,
  EmptyNotInvalid,
  FirstElement,
  LastElement,
} from "./empty-file-checks.js";
import { EmptyFileProbes, type EmptyHintFacts, type EmptyViewFacts } from "./empty-file-facts.js";
import { ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { DEFAULT_ROOT, type Rectangle } from "./geometry.js";
import { MeasuredChrome, measureChrome } from "./measured-chrome.js";
import type { EmptyHintExpectation, FirstElementPlacement } from "./empty-file-options.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";
import { KitPage } from "./kit-page.js";

/** How long the view may take to hold still after a zoom step or the explicit fit's glide (guide §5.9). */
const REFIT_WAIT_MS = 1000;

/** Room for a modeler that shows or hides the hint a frame or two after the change. */
const HINT_WAIT_MS = 1000;

const NO_HINT: EmptyHintFacts = {
  visible: false,
  text: "",
  content: null,
  actions: [],
  startScreen: false,
};

/** The arguments of `firstAndLastElement`. */
interface FirstElementWalk {
  readonly page: KitPage;
  readonly root: string;
  readonly host: ShellHost;
  readonly free: Rectangle;
  readonly lang: string;
  readonly placement: FirstElementPlacement | undefined;
  readonly expected: EmptyHintExpectation;
}

/**
 * The empty file case's reads and steps on one page and the shell root in it.
 */
class EmptyFileSteps<P extends PageLike = PageLike> {
  readonly #page: KitPage<P>;
  readonly #root: string;

  constructor(page: KitPage<P>, root: string) {
    this.#page = page;
    this.#root = root;
  }

  /**
   * The first size of the harness and its last: by default 1280 × 900 and 420 × 700, where the
   * palette moves to the second row.
   */
  static emptyFileSizes(sizes: readonly Size[]): Size[] {
    const first = sizes[0] ?? DEFAULT_SIZES[0]!;
    const last = sizes[sizes.length - 1] ?? first;
    return CaseSizes.label(first) === CaseSizes.label(last) ? [first] : [first, last];
  }

  async hintFacts(): Promise<EmptyHintFacts> {
    const page = this.#page;
    const root = this.#root;
    return (await page.inPage(EmptyFileProbes.emptyHintProbe, { root })) ?? NO_HINT;
  }

  async viewFacts(host: ShellHost): Promise<EmptyViewFacts> {
    const page = this.#page;
    const root = this.#root;
    const view = await page.inPage(EmptyFileProbes.emptyViewProbe, { root });
    if (!view)
      throw new CaseOutcome("emptyFile", host).error([
        `no element matches the shell root selector "${root}"`,
      ]);
    return view;
  }

  /** A view that held still for one poll, or the last one read once `REFIT_WAIT_MS` passed. */
  async #stillView(host: ShellHost): Promise<EmptyViewFacts> {
    const page = this.#page;
    let previous: string | null | undefined;
    return page.pollUntil(
      () => this.viewFacts(host),
      (facts) => {
        const still = facts.view === previous;
        previous = facts.view;
        return still;
      },
      REFIT_WAIT_MS,
    );
  }

  /** A click on Fit, read after its glide once the view holds still or `REFIT_WAIT_MS` passed. */
  async refit(host: ShellHost, opened: EmptyViewFacts): Promise<EmptyViewFacts> {
    const page = this.#page;
    const root = this.#root;
    const fit = await page.findTarget(root, "zoom-fit");
    if (!fit) return opened;
    await page.mouse.click(fit.client.x, fit.client.y);
    await page.waitForTimeout(FIT_ANIMATION_MS + HOVER_MARGIN_MS);
    const refitted = await this.#stillView(host);
    await page.mouse.move(PARK.x, PARK.y);
    return refitted;
  }

  /**
   * Enter on the first creating palette entry places the first element (the hint goes, the view
   * stays); Delete on it empties the diagram again (the hint returns).
   */
  static async firstAndLastElement({
    page,
    root,
    host,
    free,
    lang,
    placement,
    expected,
  }: FirstElementWalk): Promise<string[]> {
    const entry = new PaletteEntries(
      await page.inPage(PaletteProbes.paletteEntriesProbe, { root }),
    ).firstCreating();
    // A notation whose palette only switches tools has nothing to place.
    if (!entry) return [];
    await page.mouse.move(PARK.x, PARK.y);
    const viewBefore = await new EmptyFileSteps(page, root).viewFacts(host);
    const before = await page.shapes(root);
    const after = await page.enterOnEntry(root, entry.action, before);
    if (!after)
      return [`first element: the palette's roving focus does not reach "${entry.action}"`];
    const hint = await page.pollUntil(
      () => new EmptyFileSteps(page, root).hintFacts(),
      (facts) => !facts.visible,
      HINT_WAIT_MS,
    );
    const known = new Set(before.map((shape) => shape.id));
    const added = after.filter((shape) => !known.has(shape.id));
    const problems = new FirstElement({
      entry: entry.action,
      before,
      after,
      bounds:
        added.length === 1
          ? await page.inPage(EmptyFileProbes.elementBoundsProbe, { root, id: added[0]!.id })
          : undefined,
      hint,
      viewBefore,
      viewAfter: await new EmptyFileSteps(page, root).viewFacts(host),
      free,
      placement,
    }).problems();
    if (added.length !== 1) return problems;
    const id = added[0]!.id;
    // The label editor a notation opens on its new element closes first.
    await page.closeByEscape();
    const current = (await page.shapes(root)).find((shape) => shape.id === id);
    if (!current) {
      problems.push(
        ...new LastElement({ id, removedBy: "Escape", hint: NO_HINT, free }).problems(
          host,
          lang,
          expected,
        ),
      );
      return problems;
    }
    if (!current.selected) await page.mouse.click(current.client.x, current.client.y);
    await page.focusTarget(root, "canvas");
    await page.keyboard.press("Delete");
    await page.settle();
    const removed = !(await page.shapes(root)).some((shape) => shape.id === id);
    const returned = await page.pollUntil(
      () => new EmptyFileSteps(page, root).hintFacts(),
      (facts) => facts.visible,
      removed ? HINT_WAIT_MS : 0,
    );
    await page.mouse.move(PARK.x, PARK.y);
    problems.push(
      ...new LastElement({
        id,
        removedBy: removed ? "Delete" : null,
        hint: returned,
        free,
      }).problems(host, lang, expected),
    );
    return problems;
  }

  /**
   * Guide §5.9 and §8: in the web app every new document opens like the first, so File > New diagram
   * after a document with content shows 100 % (or the plot fitted) and the empty-file hint. The
   * document is zoomed out a step first, so the view is never already at 100 %: a web app that does
   * not start the new diagram as a first open keeps that zoom. Nothing to check without a "New
   * diagram" in the File group.
   */
  async newDiagramAfterDocument(
    harness: ShellConformanceHarness<P>,
    size: Size,
  ): Promise<string[]> {
    const page = this.#page;
    const root = this.#root;
    const host = harness.host;
    await page.open(harness, { size, requested: LIGHT });
    await page.mouse.move(PARK.x, PARK.y);
    await page.settle();
    const lang = await page.inPage(PageProbes.documentLangProbe, null);
    const zoomOut = await page.findTarget(root, "zoom-out");
    if (zoomOut) {
      await page.mouse.click(zoomOut.client.x, zoomOut.client.y);
      await page.mouse.move(PARK.x, PARK.y);
      await this.#stillView(host);
    }
    if (!(await page.openMenuByClick(root))) return [];
    const item = await page.inPage(PageProbes.menuItemProbe, { root, menuId: "new-diagram" });
    if (!item) {
      await page.closeByEscape();
      return [];
    }
    await page.mouse.click(item.x, item.y);
    await page.settle();
    const hint = await page.pollUntil(
      () => this.hintFacts(),
      (facts) => facts.visible,
      HINT_WAIT_MS,
    );
    await page.mouse.move(PARK.x, PARK.y);
    const opened = await this.#stillView(host);
    const free = MeasuredChrome.of(await measureChrome(page, root)).freeRectangle(host);
    const problems = new EmptyHint({
      hint,
      free,
      host,
      lang,
      expected: harness.emptyHint ?? "shown",
    }).problems();
    const refitted = opened.fitDisabled ? undefined : await this.refit(host, opened);
    problems.push(...new EmptyView(opened).problems(refitted));
    return problems;
  }
}

/**
 * Guide §5.9, §8 (design system 1.23.0) and §13.5 on every empty document the harness lists
 * (`documents`: "empty", and "blank" for a file of zero bytes): it opens at 100 %, or fitted to a
 * plot that always counts, without an invalid-file state, and the middle of the free rectangle
 * shows the empty-file hint, in the web app without "Insert example". At the first size the first
 * element, placed by Enter on the palette, takes the hint away without moving the view, and
 * deleting it brings the hint back. In the web app File > New diagram after a document with
 * content opens the same way.
 */
export const emptyFileCase: ShellConformanceCase = {
  name: "emptyFile",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    const host = harness.host;
    const listed = harness.documents ?? [];
    const skipped = new EmptyDocuments(host).skips(listed);
    const documents = EMPTY_DOCUMENTS.filter((key) => listed.includes(key));
    const root = harness.root ?? DEFAULT_ROOT;
    const hintExpected = harness.emptyHint ?? "shown";
    const problems: string[] = [];
    for (const document of documents) {
      for (const [index, size] of EmptyFileSteps.emptyFileSizes(
        harness.sizes ?? DEFAULT_SIZES,
      ).entries()) {
        const where = (problem: string) =>
          `[document "${document}", ${CaseSizes.label(size)}] ${problem}`;
        await page.open(harness, { size, requested: LIGHT, document });
        await page.mouse.move(PARK.x, PARK.y);
        await page.settle();
        const lang = await page.inPage(PageProbes.documentLangProbe, null);
        const opened = await new EmptyFileSteps(page, root).viewFacts(host);
        const free = MeasuredChrome.of(await measureChrome(page, root)).freeRectangle(host);
        problems.push(
          ...new EmptyHint({
            hint: await new EmptyFileSteps(page, root).hintFacts(),
            free,
            host,
            lang,
            expected: hintExpected,
          })
            .problems()
            .map(where),
        );
        const refitted = opened.fitDisabled
          ? undefined
          : await new EmptyFileSteps(page, root).refit(host, opened);
        problems.push(...new EmptyView(opened).problems(refitted).map(where));
        if (index > 0) continue;
        // An invalid file shows its marks and the status box this long after the import.
        await page.waitForTimeout(INVALID_STATUS_DELAY_MS);
        const state = await page.inPage(ShellProbes.readOnlyStateProbe, { root });
        if (state) problems.push(...new EmptyNotInvalid(state).problems().map(where));
        problems.push(
          ...(
            await EmptyFileSteps.firstAndLastElement({
              page,
              root,
              host,
              free,
              lang,
              placement: harness.firstElement,
              expected: hintExpected,
            })
          ).map(where),
        );
      }
    }
    if (host === "web" && documents.includes("empty")) {
      const [size] = EmptyFileSteps.emptyFileSizes(harness.sizes ?? DEFAULT_SIZES) as [Size];
      const where = (problem: string) =>
        `[File > New diagram after a document, ${CaseSizes.label(size)}] ${problem}`;
      problems.push(
        ...(await new EmptyFileSteps(page, root).newDiagramAfterDocument(harness, size)).map(where),
      );
    }
    return new CaseOutcome("emptyFile", host).finish(problems, skipped);
  },
};

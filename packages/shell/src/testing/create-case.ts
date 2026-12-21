import { PaletteEntries } from "./checks.js";
import { CreatedElement } from "./palette-checks.js";
import { PaletteProbes } from "./palette-facts.js";
import { DiagramProbes } from "./diagram-facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import { MeasuredChrome, measureChrome } from "./measured-chrome.js";
import type { ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { CREATE_WAIT_MS, LIGHT, PARK } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";

import { KitPage } from "./kit-page.js";

export const createCase: ShellConformanceCase = {
  name: "create",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const entry = new PaletteEntries(
      await page.inPage(PaletteProbes.paletteEntriesProbe, { root }),
    ).firstCreating();
    // A notation whose palette only switches tools has nothing to place.
    if (!entry) return undefined;
    await page.mouse.move(PARK.x, PARK.y);
    const free = MeasuredChrome.of(await measureChrome(page, root)).freeRectangle(harness.host);
    const { documentState } = harness;
    const documentBefore = await documentState?.(page.raw);
    const before = await page.shapes(root);
    const after = await page.enterOnEntry(root, entry.action, before);
    if (!after) {
      throw new CaseOutcome("create", harness.host).error([
        `create: the palette's roving focus does not reach "${entry.action}"`,
      ]);
    }
    const canvas = await page.inPage(DiagramProbes.canvasStateProbe, { root });
    const documentChanged =
      documentState && documentBefore !== undefined
        ? await page.documentChangedFrom(documentState, documentBefore, CREATE_WAIT_MS)
        : undefined;
    const problems = new CreatedElement({
      entry: entry.action,
      before,
      after,
      canvas,
      free,
      documentChanged,
    }).problems();
    await page.closeByEscape();
    const skipped = documentState
      ? []
      : [CaseOutcome.documentStateSkip("that a created element reaches the document")];
    return new CaseOutcome("create", harness.host).finish(problems, skipped);
  },
};

import { INVALID_STATUS_DELAY_MS } from "../core/index.js";
import { MenuEntries, PaletteEntries, ReadOnlyState } from "./checks.js";
import { DocumentChange } from "./label-editor-checks.js";
import { ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness, ShellSkip } from "./harness.js";
import type { PageLike } from "./page.js";
import { CREATE_WAIT_MS, LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";

import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { ShellCasePage } from "./case-page.js";
import { ColorCasePage } from "./color-case-page.js";

/** Room after `INVALID_STATUS_DELAY_MS` for the read-only marks and the status box to show. */
const READ_ONLY_WAIT_MS = 1000;

export const readOnlyCase: ShellConformanceCase = {
  name: "readOnly",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("readOnly", ["invalid"]);
    const invalid = harness.show?.invalid;
    if (!invalid) {
      if (harness.absent?.includes("invalid")) return undefined;
      return {
        skipped: [
          {
            hook: "invalid",
            reason:
              "show.invalid is undefined: the read-only canvas of an invalid file was not verified",
          },
        ],
      };
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const problems: string[] = [];
    const skipped: ShellSkip[] = [];
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const menuBefore = await page.menuEntries(root);

    await invalid(page.raw);
    await page.waitForTimeout(INVALID_STATUS_DELAY_MS);
    const state = await page.pollUntil(
      () => page.inPage(ShellProbes.readOnlyStateProbe, { root }),
      (facts) => facts === null || new ReadOnlyState(facts).problems().length === 0,
      READ_ONLY_WAIT_MS,
    );
    if (!state)
      throw new CaseOutcome("readOnly", harness.host).error([
        `no element matches the shell root selector "${root}"`,
      ]);
    await page.settle();
    problems.push(...new ReadOnlyState(state).problems());
    const { documentState } = harness;
    const documentLocked = await documentState?.(page.raw);

    const entries = await page.inPage(PaletteProbes.paletteEntriesProbe, { root });
    problems.push(...new PaletteEntries(entries).readOnlyProblems());
    problems.push(...(await new ColorCasePage(page, root).paletteColors()));
    const creating = new PaletteEntries(entries).firstCreating();
    if (creating) {
      const before = await page.shapes(root);
      const after = await page.enterOnEntry(root, creating.action, before);
      const known = new Set(before.map((shape) => shape.id));
      const added = (after ?? []).filter((shape) => !known.has(shape.id));
      if (added.length > 0) {
        problems.push(
          `read-only: Enter on palette entry "${creating.action}" added ${added.map((shape) => `"${shape.id}"`).join(", ")} (guide §13.5)`,
        );
      }
      await page.closeByEscape();
    }

    problems.push(...new MenuEntries(menuBefore).readOnlyProblems(await page.menuEntries(root)));

    const shape = await new ShellCasePage(page, root).reachableShape();
    if (shape) {
      problems.push(...(await new ShellCasePage(page, root).lockedShapeChecks(shape)));
    } else {
      skipped.push({
        hook: "open",
        reason:
          "the opened document shows no shape a pointer reaches: context pad, move, delete and label editor of the read-only canvas not verified",
      });
    }
    if (documentState && documentLocked !== undefined) {
      problems.push(
        ...new DocumentChange(
          await page.documentChangedFrom(documentState, documentLocked, CREATE_WAIT_MS),
        ).readOnlyProblems(),
      );
    } else {
      skipped.push(
        CaseOutcome.documentStateSkip("that the locked canvas leaves the document as it was"),
      );
    }
    return new CaseOutcome("readOnly", harness.host).finish(problems, skipped);
  },
};

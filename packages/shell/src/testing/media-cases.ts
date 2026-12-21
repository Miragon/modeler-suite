import { FIT_ANIMATION_MS, type ShellHost } from "../core/index.js";
import { LIGHT, PARK, SHOWN_ISLANDS } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { PaletteEntries } from "./checks.js";
import { ShellProbes } from "./facts.js";
import { PaletteProbes } from "./palette-facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type {
  ShellCaseOutcome,
  ShellConformanceCase,
  ShellConformanceHarness,
  ShellSkip,
  ToastFixture,
} from "./harness.js";
import {
  MOTION_THRESHOLD_MS,
  ReducedMotionCheck,
  FitJump,
  ForcedColorsCheck,
} from "./media-checks.js";
import { type ForcedColorsFacts, MediaProbes, type MotionScope } from "./media-facts.js";
import type { PageLike } from "./page.js";
import { CHROME_TARGET_SELECTORS, PageProbes } from "./page-tools.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";

/** Room after a click on Fit for its 250ms glide to show, and a frame or two on either side. */
const FIT_WATCH_MS = FIT_ANIMATION_MS + 250;

/** Room for a dialog a menu entry opens to show up (a modeler that builds it a frame later). */
const DIALOG_WAIT_MS = 500;

/** Shown by the `reducedMotion` case, so the toast's slide-in is part of the walk. */
const MOTION_TOAST: ToastFixture = { status: "info", text: "Conformance: a toast without motion" };

/** The steps of the walk under reduced motion, each with what it leaves open for the probes. */
interface MotionStep {
  state: string;
  act(): Promise<unknown>;
  /** Closes what `act` opened, after the probes ran. */
  after?(): Promise<unknown>;
}

/** What the fit's jump walks on: the page, its root, the step runner and what the walk collects. */
interface FitJumpWalk<P extends PageLike> {
  readonly page: KitPage<P>;
  readonly root: string;
  readonly run: (step: MotionStep) => Promise<void>;
  readonly problems: string[];
  readonly skipped: ShellSkip[];
}

/**
 * Guide §5.14 and §7: under `prefers-reduced-motion: reduce` (every host, through
 * `page.emulateMedia`) and under VS Code's reduce motion (`ide`, its body class) nothing moves, and
 * an explicit fit jumps (§5.9).
 */
class ReducedMotionCase implements ShellConformanceCase {
  readonly name = "reducedMotion";

  async run<P extends PageLike>(
    rawPage: P,
    harness: ShellConformanceHarness<P>,
  ): Promise<ShellCaseOutcome | void> {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("reducedMotion", [...SHOWN_ISLANDS, "toast"]);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const problems: string[] = [];
    const skipped: ShellSkip[] = [...HarnessHooks.of(harness).missing("the motion")];
    const walk = async (label: string, prepare: () => Promise<unknown>) => {
      const result = await ReducedMotionCase.motionWalk(page, harness, root, prepare);
      problems.push(...result.problems.map((problem) => `[${label}] ${problem}`));
      skipped.push(...result.skipped);
    };
    const emulateMedia = page.raw.emulateMedia?.bind(page.raw);
    if (emulateMedia) {
      await emulateMedia({ reducedMotion: "reduce" });
      try {
        await page.open(harness, { size, requested: LIGHT });
        await walk("prefers-reduced-motion", async () => undefined);
      } finally {
        await emulateMedia({ reducedMotion: null });
      }
    } else {
      skipped.push({
        hook: "open",
        reason:
          "page.emulateMedia is undefined: the modeler under prefers-reduced-motion was not verified",
      });
    }
    if (harness.host === "ide" && harness.ideHost !== "orca") {
      await page.open(harness, { size, requested: LIGHT });
      try {
        await walk("VS Code's reduce motion", () =>
          page.inPage(MediaProbes.hostReduceMotionProbe, true),
        );
      } finally {
        // Only a closed page fails here, and it has no body class left to take back.
        await page.inPage(MediaProbes.hostReduceMotionProbe, false).catch(() => undefined);
      }
    }
    return new CaseOutcome("reducedMotion", harness.host).finish(problems, skipped);
  }

  /**
   * One walk under reduced motion: for each step, the transitions and animations its computed styles
   * set and the animations that ran while it happened; then the jump of an explicit fit.
   * `prepare` runs before every step (VS Code's body class, put back after a navigation).
   */
  static async motionWalk<P extends PageLike>(
    page: KitPage<P>,
    harness: ShellConformanceHarness<P>,
    root: string,
    prepare: () => Promise<unknown>,
  ): Promise<{ problems: string[]; skipped: ShellSkip[] }> {
    const scope: MotionScope = {
      root,
      wholeDocument: harness.host !== "embedded",
      thresholdMs: MOTION_THRESHOLD_MS,
    };
    const problems: string[] = [];
    const skipped: ShellSkip[] = [];
    // A style that sets motion is reported in the first state that shows it, not in every later one.
    const styledBefore = new Set<string>();
    const run = async (step: MotionStep): Promise<void> => {
      await prepare();
      await page.inPage(MediaProbes.watchMotionProbe, scope);
      await step.act();
      await page.settle();
      const styled = await page.inPage(MediaProbes.motionStylesProbe, scope);
      if (!styled)
        throw new CaseOutcome("reducedMotion", harness.host).error([
          `no element matches the shell root selector "${root}"`,
        ]);
      const unseen = styled.filter((record) => {
        const key = `${record.description} ${record.kind} ${record.name}`;
        return !styledBefore.has(key) && styledBefore.add(key);
      });
      problems.push(
        ...new ReducedMotionCheck(step.state).problems(
          unseen,
          await page.inPage(MediaProbes.motionWatchProbe, null),
        ),
      );
      await step.after?.();
    };

    await page.settle();
    await page.mouse.move(PARK.x, PARK.y);
    await run({ state: "as opened", act: async () => undefined });
    await run({
      state: "with the menu open",
      act: () => page.openMenuByClick(root),
      after: () => page.closeByEscape(),
    });
    await run({
      state: "with a chrome tooltip",
      act: () => page.hover(root, "zoom-in"),
      after: () => page.mouse.move(PARK.x, PARK.y),
    });
    const shape = (await page.shapes(root)).find((candidate) => candidate.hit);
    if (shape) {
      await run({
        state: `with "${shape.id}" selected`,
        async act() {
          await page.mouse.click(shape.client.x, shape.client.y);
          await page.mouse.move(PARK.x, PARK.y);
        },
      });
    } else {
      skipped.push({
        hook: "open",
        reason:
          "the opened document shows no shape a pointer reaches: the motion of a selection was not verified",
      });
    }
    for (const island of SHOWN_ISLANDS) {
      const show = harness.show?.[island];
      if (show) await run({ state: `after show.${island}`, act: () => show(page.raw) });
    }
    const toast = harness.host === "web" ? harness.show?.toast : undefined;
    if (toast) await run({ state: "with a toast", act: () => toast(page.raw, MOTION_TOAST) });

    await prepare();
    await ReducedMotionCase.#fitJump({ page, root, run, problems, skipped });
    return { problems, skipped };
  }

  /** The jump of an explicit fit, once the zoom moved away from it: no glide under reduced motion. */
  static async #fitJump<P extends PageLike>({
    page,
    root,
    run,
    problems,
    skipped,
  }: FitJumpWalk<P>): Promise<void> {
    const buttons = await page.inPage(ShellProbes.zoomButtonsProbe, { root });
    if (!buttons.in || !buttons.fit) {
      problems.push(
        "fit: no zoom in or Fit control, so whether an explicit fit jumps was not verified",
      );
      return;
    }
    const click = (target: "zoom-in" | "zoom-fit") =>
      page.inPage(PageProbes.scriptedClickProbe, {
        root,
        selector: CHROME_TARGET_SELECTORS[target],
      });
    await click("zoom-in");
    await click("zoom-in");
    await page.settle();
    const fit = (await page.inPage(ShellProbes.zoomButtonsProbe, { root })).fit;
    if (fit?.attributes["aria-disabled"] === "true") {
      skipped.push({
        hook: "open",
        reason:
          "Fit is aria-disabled on the opened document: whether an explicit fit jumps was not verified",
      });
      return;
    }
    await run({
      state: "while Fit jumps",
      async act() {
        await page.inPage(MediaProbes.watchViewProbe, { root });
        await click("zoom-fit");
        await page.waitForTimeout(FIT_WATCH_MS);
        problems.push(
          ...new FitJump(await page.inPage(MediaProbes.viewWatchProbe, null)).problems(),
        );
      },
    });
  }
}

export const reducedMotionCase: ShellConformanceCase = new ReducedMotionCase();

/**
 * Guide §5.14 and §12 under `forced-colors: active` (every host, through `page.emulateMedia`):
 * islands, the open dropdown and the modeler's dialogs keep their border in CanvasText, the
 * pressed tool its 2px inset ring in Highlight, the keyboard focus its ring in Highlight, the
 * status box its bar in CanvasText, the tools' icons their CanvasText.
 */
class ForcedColorsCase implements ShellConformanceCase {
  readonly name = "forcedColors";

  async run<P extends PageLike>(
    rawPage: P,
    harness: ShellConformanceHarness<P>,
  ): Promise<ShellCaseOutcome | void> {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("forcedColors", SHOWN_ISLANDS);
    const emulateMedia = page.raw.emulateMedia?.bind(page.raw);
    if (!emulateMedia) {
      return {
        skipped: [
          {
            hook: "open",
            reason:
              "page.emulateMedia is undefined: the modeler under forced colours was not verified",
          },
        ],
      };
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const problems: string[] = [];
    // A part that loses its border is reported in the first state that shows it, not in every later one.
    const reported = new Set<string>();
    const report = (state: string, found: readonly string[]) => {
      for (const problem of found)
        if (!reported.has(problem) && reported.add(problem)) problems.push(`[${state}] ${problem}`);
    };
    await emulateMedia({ forcedColors: "active" });
    try {
      await page.open(harness, { size, requested: LIGHT });
      await page.settle();
      await page.mouse.move(PARK.x, PARK.y);
      const opened = await ForcedColorsCase.forcedFacts(page, root, harness.host);
      const { system } = opened;
      report("as opened", ForcedColorsCheck.forcedColorsProblems(opened));

      const tools = (await page.inPage(PaletteProbes.paletteEntriesProbe, { root })).filter(
        (entry) => PaletteEntries.isTool(entry) && !entry.disabled,
      );
      const tool = tools.find((entry) => entry.action === "lasso-tool") ?? tools[0];
      if (tool) {
        await page.mouse.click(tool.client.x, tool.client.y);
        await page.settle();
        await page.mouse.move(PARK.x, PARK.y);
        const pressed = (await ForcedColorsCase.forcedFacts(page, root, harness.host)).entries.find(
          (entry) => entry.action === tool.action,
        );
        if (pressed?.pressed)
          problems.push(...new ForcedColorsCheck(system).pressedToolProblems(pressed));
        else
          problems.push(
            `palette: clicking tool "${tool.action}" does not set aria-pressed="true" (guide §5.5)`,
          );
        await page.closeByEscape();
      }

      if (await page.focusTarget(root, "zoom-out")) {
        await page.keyboard.press("Tab");
        problems.push(
          ...new ForcedColorsCheck(system).focusRingProblems(
            await page.inPage(MediaProbes.focusRingProbe, { root }),
            "Tab from zoom out",
          ),
        );
      }

      const { menu, dialogs } = await ForcedColorsCase.menuAndDialogBorders(
        page,
        root,
        harness.host,
        system,
      );
      report("with the menu open", menu);
      problems.push(...dialogs);

      for (const island of SHOWN_ISLANDS) {
        const show = harness.show?.[island];
        if (!show) continue;
        await show(page.raw);
        await page.settle();
        report(
          `after show.${island}`,
          ForcedColorsCheck.forcedColorsProblems(
            await ForcedColorsCase.forcedFacts(page, root, harness.host),
          ),
        );
      }
    } finally {
      await emulateMedia({ forcedColors: null });
    }
    return new CaseOutcome("forcedColors", harness.host).finish(
      problems,
      HarnessHooks.of(harness).missing("the forced colours"),
    );
  }

  static async forcedFacts(
    page: KitPage,
    root: string,
    host: ShellHost,
  ): Promise<ForcedColorsFacts> {
    const facts = await page.inPage(MediaProbes.forcedColorsProbe, { root });
    if (!facts)
      throw new CaseOutcome("forcedColors", host).error([
        `no element matches the shell root selector "${root}"`,
      ]);
    return facts;
  }

  /**
   * The open dropdown's border, then each dialog entry of the menu outside the File group (whose
   * Open… asks the browser for a file) clicked: the border of the dialog it shows, if one shows in the
   * page (a host's own dialog does not).
   */
  static async menuAndDialogBorders(
    page: KitPage,
    root: string,
    host: ShellHost,
    system: ForcedColorsFacts["system"],
  ): Promise<{ menu: string[]; dialogs: string[] }> {
    if (!(await page.openMenuByClick(root)))
      return { menu: ["menu: no visible menu trigger to open it"], dialogs: [] };
    const menu = ForcedColorsCheck.forcedColorsProblems(
      await ForcedColorsCase.forcedFacts(page, root, host),
    );
    const dialogs: string[] = [];
    const entries = ((await page.inPage(ShellProbes.menuEntriesProbe, { root })) ?? []).filter(
      (entry) =>
        entry.popup === "dialog" && !entry.disabled && entry.group !== "file" && entry.menuId,
    );
    await page.closeByEscape();
    let previous: string | undefined;
    for (const [index, entry] of entries.entries()) {
      const after = previous === undefined ? "" : ` after the dialog of "${previous}"`;
      const opened =
        (await page.openMenuByClick(root)) &&
        (await page.inPage(ShellProbes.menuEntriesProbe, { root })) !== null;
      if (!opened) {
        const unchecked = entries.slice(index).map((rest) => `"${rest.name}"`);
        const what =
          unchecked.length === 1
            ? `the border of the dialog of ${unchecked[0]} was`
            : `the borders of the dialogs of ${unchecked.join(", ")} were`;
        dialogs.push(
          `forced colours: the menu did not open again${after}, so ${what} not verified`,
        );
        break;
      }
      const item = await page.inPage(PageProbes.menuItemProbe, { root, menuId: entry.menuId! });
      if (!item) {
        dialogs.push(
          `forced colours: the open menu no longer shows "${entry.name}"${after}, so the border of its dialog was not verified`,
        );
        await page.closeByEscape();
        continue;
      }
      previous = entry.name;
      await page.mouse.click(item.x, item.y);
      await page.settle();
      const panels = await page.pollUntil(
        () =>
          page.inPage(MediaProbes.dialogPanelsProbe, { root, wholeDocument: host !== "embedded" }),
        (found) => found.length > 0,
        DIALOG_WAIT_MS,
      );
      dialogs.push(...new ForcedColorsCheck(system).dialogBorderProblems(entry.name, panels));
      await page.closeByEscape();
    }
    return { menu, dialogs };
  }
}

export const forcedColorsCase: ShellConformanceCase = new ForcedColorsCase();

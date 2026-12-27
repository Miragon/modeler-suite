import { FIT_ANIMATION_MS, type ShellHost } from "../core/index.js";
import { LIGHT, POLL_MS } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { LabelEditorState, LabelEditorStep, DocumentChange } from "./label-editor-checks.js";
import { type LabelEditorFacts, DiagramProbes } from "./diagram-facts.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type {
  LabelEditorHooks,
  ShellCaseOutcome,
  ShellConformanceCase,
  ShellConformanceHarness,
  ShellSkip,
} from "./harness.js";
import type { PageLike } from "./page.js";
import { type CanvasKey, CHROME_TARGET_SELECTORS, PageProbes } from "./page-tools.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";

/** Room for a view change to land and hold still: the fit's animation, a resize's frame, a margin. */
const VIEW_WAIT_MS = FIT_ANIMATION_MS + 750;

/**
 * Room for a modeler that commits a moment after the view held still or after the click: a
 * debounced resize handler, a commit a frame or two late.
 */
const COMMIT_WAIT_MS = 500;

/** The resize narrows the page like a side bar or panel opening next to the editor. */
const RESIZED_WIDTH_FACTOR = 0.75;
const MIN_RESIZED_WIDTH = 320;

interface ViewStep {
  name: string;
  /** Whether the step is due in the view before it (`LabelEditorFacts.view`); without it, always. */
  due?(view: string | null): boolean;
  /** Changes the view through the shell; `false` when there is nothing to trigger it with. */
  run(page: KitPage, root: string): Promise<boolean>;
}

const containerResize: ViewStep = {
  name: "a container resize",
  async run(page) {
    const { width, height } = await page.evaluate(LabelEditorCase.viewportSizeProbe, null);
    const narrower = Math.max(MIN_RESIZED_WIDTH, Math.round(width * RESIZED_WIDTH_FACTOR));
    if (narrower >= width) return false;
    await page.setViewportSize({ width: narrower, height });
    return true;
  },
};

const ZOOM_IN_KEY: CanvasKey = { key: "=", code: "Equal", ctrlKey: true };

interface OpenedEditor {
  typed: string;
  /** `documentState` once the editor was open with the typed text. */
  documentAtOpen: string;
}

/** The arguments of `openEditor`. */
interface EditorOpening<P extends PageLike> {
  readonly page: KitPage<P>;
  readonly root: string;
  readonly hooks: LabelEditorHooks<P>;
  readonly documentState: (page: P) => Promise<string>;
  readonly harness: ShellConformanceHarness<P>;
  readonly problems: readonly string[];
}

/**
 * Contract L5 through the shell's own view changes: over a label editor with typed text, zoom in
 * and Fit (clicked), Cmd/Ctrl+Plus (twice when the first lands on 100 %), Cmd/Ctrl+0 and Shift+1
 * (at the canvas) and a container resize (the refit) never commit it (L5), nor take it down (L5
 * only recommends that, the shell kit requires it); then a click on the canvas, the user's commit,
 * must change the document.
 */
class LabelEditorCase implements ShellConformanceCase {
  readonly name = "labelEditor";

  async run<P extends PageLike>(
    rawPage: P,
    harness: ShellConformanceHarness<P>,
  ): Promise<ShellCaseOutcome | void> {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("labelEditor", ["labelEditor"]);
    const hooks = harness.labelEditor;
    if (!hooks) {
      if (harness.absent?.includes("labelEditor")) return undefined;
      return {
        skipped: [
          {
            hook: "labelEditor",
            reason:
              "harness.labelEditor is undefined: that the shell's zoom, fit and refit never commit or close an open label editor was not verified",
          },
        ],
      };
    }
    const { documentState } = harness;
    if (!documentState) {
      return {
        skipped: [
          CaseOutcome.documentStateSkip(
            "that the shell's zoom, fit and refit never commit an open label editor",
          ),
        ],
      };
    }
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    await LabelEditorCase.editorFacts(page, root, harness.host);
    const problems: string[] = [];
    let editor = await LabelEditorCase.openEditor({
      page,
      root,
      hooks,
      documentState,
      harness,
      problems,
    });
    let committed = false;

    for (const step of VIEW_STEPS) {
      const before = await LabelEditorCase.editorFacts(page, root, harness.host);
      if (step.due && !step.due(before.view)) continue;
      if (!(await step.run(page, root))) {
        problems.push(`label editor: ${step.name} found nothing to act on`);
        continue;
      }
      const after = await LabelEditorCase.afterViewChange(page, root, harness.host, before.view);
      const documentChanged = (await documentState(page.raw)) !== editor.documentAtOpen;
      problems.push(
        ...new LabelEditorStep({
          step: step.name,
          typed: editor.typed,
          viewBefore: before.view,
          after,
          documentChanged,
        }).problems(),
      );
      committed ||= documentChanged;
      // The next step needs an editor with typed text that no commit has written yet.
      if (documentChanged || !after.editing || !after.text.includes(editor.typed)) {
        editor = await LabelEditorCase.openEditor({
          page,
          root,
          hooks,
          documentState,
          harness,
          problems,
        });
      }
    }

    const skipped: ShellSkip[] = [];
    if (!committed) {
      const spot = await page.inPage(DiagramProbes.emptyCanvasSpotProbe, { root });
      if (spot) {
        await page.mouse.click(spot.x, spot.y);
        await page.settle();
        problems.push(
          ...new DocumentChange(
            await page.documentChangedFrom(documentState, editor.documentAtOpen, COMMIT_WAIT_MS),
          ).labelCommitProblems(),
        );
      } else {
        skipped.push({
          hook: "open",
          reason:
            "the canvas shows no empty spot a pointer reaches: that documentState sees a commit was not verified",
        });
      }
    }
    return new CaseOutcome("labelEditor", harness.host).finish(problems, skipped);
  }

  static chromeClick(name: string, target: "zoom-in" | "zoom-fit"): ViewStep {
    return {
      name,
      run: (page, root) =>
        page.inPage(PageProbes.scriptedClickProbe, {
          root,
          selector: CHROME_TARGET_SELECTORS[target],
        }),
    };
  }

  static canvasKey(name: string, key: CanvasKey): ViewStep {
    return { name, run: (page, root) => page.inPage(PageProbes.canvasKeyProbe, { root, key }) };
  }

  static viewportSizeProbe(_: null) {
    return { width: window.innerWidth, height: window.innerHeight };
  }

  static async editorFacts(
    page: KitPage,
    root: string,
    host: ShellHost,
  ): Promise<LabelEditorFacts> {
    const facts = await page.inPage(DiagramProbes.labelEditorProbe, { root });
    if (!facts)
      throw new CaseOutcome("labelEditor", host).error([
        `no element matches the shell root selector "${root}"`,
      ]);
    return facts;
  }

  /**
   * The facts once the view differs from `before` and held still for one poll (or `VIEW_WAIT_MS`
   * passed), and then `COMMIT_WAIT_MS` more. The full wait, not a poll that stops at the first
   * commit, keeps a late commit with the step that caused it: the editor opened for the next step
   * would otherwise take the commits still pending from this one.
   */
  static async afterViewChange(
    page: KitPage,
    root: string,
    host: ShellHost,
    before: string | null,
  ): Promise<LabelEditorFacts> {
    let previous = await LabelEditorCase.editorFacts(page, root, host);
    for (let waited = 0; waited < VIEW_WAIT_MS; waited += POLL_MS) {
      await page.waitForTimeout(POLL_MS);
      const current = await LabelEditorCase.editorFacts(page, root, host);
      if (current.view !== before && current.view === previous.view) break;
      previous = current;
    }
    await page.waitForTimeout(COMMIT_WAIT_MS);
    await page.settle();
    return LabelEditorCase.editorFacts(page, root, host);
  }

  /**
   * `labelEditor.open`, checked; the typed text and the document it left. Without an open editor
   * the case cannot go on.
   */
  static async openEditor<P extends PageLike>({
    page,
    root,
    hooks,
    documentState,
    harness,
    problems,
  }: EditorOpening<P>): Promise<OpenedEditor> {
    const typed = await hooks.open(page.raw);
    await page.settle();
    const opened = new LabelEditorState(
      await LabelEditorCase.editorFacts(page, root, harness.host),
    ).openProblems(typed);
    if (opened.length > 0)
      throw new CaseOutcome("labelEditor", harness.host).error([...problems, ...opened]);
    return { typed, documentAtOpen: await documentState(page.raw) };
  }
}

/**
 * The shell's own view changes. The kit triggers them without moving the focus (a scripted click,
 * keys dispatched at the canvas), so a modeler that commits on blur is not blamed for the click a
 * user makes elsewhere. Each zoom in takes the view off the fitted one, so the fit and the refit
 * after it change the view again. A zoom step snaps to the raster of guide §5.8 first, so from a
 * fit between about 64 % and 86 % the first one lands on exactly 100 %; one more then takes the
 * view off 100 %, so that Cmd/Ctrl+0 changes it too.
 */
const VIEW_STEPS: readonly ViewStep[] = [
  LabelEditorCase.chromeClick("a click on zoom in", "zoom-in"),
  LabelEditorCase.chromeClick("a click on Fit", "zoom-fit"),
  LabelEditorCase.canvasKey("Cmd/Ctrl+Plus on the canvas", ZOOM_IN_KEY),
  {
    ...LabelEditorCase.canvasKey(
      "one more Cmd/Ctrl+Plus on the canvas (the view stood at 100 %)",
      ZOOM_IN_KEY,
    ),
    due: LabelEditorState.isViewAtActualSize,
  },
  LabelEditorCase.canvasKey("Cmd/Ctrl+0 on the canvas", {
    key: "0",
    code: "Digit0",
    ctrlKey: true,
  }),
  LabelEditorCase.canvasKey("Cmd/Ctrl+Plus on the canvas after Cmd/Ctrl+0", ZOOM_IN_KEY),
  LabelEditorCase.canvasKey("Shift+1 on the canvas", { key: "!", code: "Digit1", shiftKey: true }),
  containerResize,
];

export const labelEditorCase: ShellConformanceCase = new LabelEditorCase();

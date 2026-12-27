import { expect, type Page } from "@playwright/test";
import { LabelEditor } from "@miragon/modeler-shell/testing";

/**
 * The shell kit's `labelEditor`: a double-click on a domain event opens its label editor, then a
 * label the sticky does not hold yet is typed over the selected text, without committing.
 */
export function domainEventLabelEditor(): LabelEditor {
  return new LabelEditor({
    elements: '.djs-container .djs-shape[data-element-id^="event_"]',
    editor: "textarea.event-storming-label-textarea",
    draft: (opening) => `Typed label ${opening}`,
  });
}

/**
 * Each annotation stands between two stickies and reaches past both: the board's left edge, and its
 * right edge, where the slant of the italic is the last thing drawn.
 */
export const ANNOTATED_BOARD = [
  "title Annotated",
  "command Place Order [100, 100]",
  "event Order Placed [100, 400]",
  "command Ship Order [1500, 100]",
  "event Order Shipped [1500, 400]",
  "Place Order -> Order Placed; a very long arrow annotation that runs far wider than either sticky",
  "Ship Order -> Order Shipped; another long annotation that is the right edge of the whole board",
].join("\n");

/**
 * Holds every Geist file the page asks for back by a second, as a slow network would, so that a
 * board opens before the font it measures its annotations in. Gives how many it held back.
 */
export async function delayGeist(page: Page): Promise<() => number> {
  let delayed = 0;
  await page.route(/geist.*\.woff2/i, async (route) => {
    delayed += 1;
    await new Promise((resolve) => setTimeout(resolve, 1000));
    await route.continue();
  });
  return () => delayed;
}

/** Whether the annotations are drawn in Geist by now, not in the fallback. */
export function geistDrawsAnnotations(page: Page): Promise<boolean> {
  return page.evaluate(() => document.fonts.check('italic 11px "Geist Variable"', "annotation"));
}

interface ScreenBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface FitFacts {
  /** The box around everything the board draws, in container px. */
  content: ScreenBox;
  /** The container minus the shell's fit insets. */
  free: ScreenBox;
  zoom: number;
}

interface FitPage {
  modeler?: { diagram: FitDiagram };
  shell?: FitShell;
  __eventStormingViewer?: FitDiagram;
  __eventStormingApp?: { shell: FitShell };
}
interface FitDiagram {
  get(name: "canvas"): {
    viewbox(): { scale: number };
    getSize(): { width: number; height: number };
    getContainer(): HTMLElement;
  };
}
interface FitShell {
  fitInsets(): { top: number; right: number; bottom: number; left: number };
}

/**
 * Where the board stands in the free rectangle, in the webview or the web app. The content is
 * read from what the canvas draws, not from the shapes: an arrow annotation can reach past every
 * sticky.
 */
async function fitFacts(page: Page): Promise<FitFacts> {
  return page.evaluate(() => {
    const host = window as unknown as FitPage;
    const diagram = host.modeler?.diagram ?? host.__eventStormingViewer;
    const shell = host.shell ?? host.__eventStormingApp?.shell;
    if (!diagram || !shell) throw new Error("no board and no shell on the page");
    const canvas = diagram.get("canvas");
    const container = canvas.getContainer();
    const origin = container.getBoundingClientRect();
    const drawn = [
      ...container.querySelectorAll(".djs-shape > .djs-visual, .djs-connection > .djs-visual"),
    ].map((visual) => visual.getBoundingClientRect());
    if (drawn.length === 0) throw new Error("the board draws nothing");
    const size = canvas.getSize();
    const insets = shell.fitInsets();
    return {
      content: {
        left: Math.min(...drawn.map((box) => box.left)) - origin.left,
        top: Math.min(...drawn.map((box) => box.top)) - origin.top,
        right: Math.max(...drawn.map((box) => box.right)) - origin.left,
        bottom: Math.max(...drawn.map((box) => box.bottom)) - origin.top,
      },
      free: {
        left: insets.left,
        top: insets.top,
        right: size.width - insets.right,
        bottom: size.height - insets.bottom,
      },
      zoom: canvas.viewbox().scale,
    };
  });
}

/**
 * Guide §5.9: the fitted board stands centred in the free rectangle and, below 100 %, touches it
 * on one axis, so the shell's insets are its only margin (content bounds with a padding would
 * leave a gap).
 */
export async function expectFittedToContentBounds(page: Page): Promise<void> {
  const { content, free, zoom } = await fitFacts(page);
  expect(content.left).toBeGreaterThanOrEqual(free.left - 1);
  expect(content.top).toBeGreaterThanOrEqual(free.top - 1);
  expect(content.right).toBeLessThanOrEqual(free.right + 1);
  expect(content.bottom).toBeLessThanOrEqual(free.bottom + 1);
  expect(Math.abs(content.left + content.right - free.left - free.right)).toBeLessThan(2);
  expect(Math.abs(content.top + content.bottom - free.top - free.bottom)).toBeLessThan(2);
  if (zoom < 0.999) {
    const gap = Math.min(content.left - free.left, content.top - free.top);
    expect(gap).toBeLessThan(1);
  }
}

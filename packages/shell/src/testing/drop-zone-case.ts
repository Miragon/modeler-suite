import type { Size } from "../core/index.js";
import { LIGHT } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import { CaseSizes } from "./case-sizes.js";
import { DEFAULT_ROOT } from "./geometry.js";
import { measureChrome } from "./measured-chrome.js";
import type { DropFixture, ShellConformanceCase, ShellConformanceHarness } from "./harness.js";
import type { PageLike } from "./page.js";
import { PageProbes } from "./page-tools.js";

import { DropState, type ExpectedDrop } from "./drop-checks.js";
import { WebProbes } from "./web-facts.js";
import { HarnessHooks } from "./harness-hooks.js";
import { KitPage } from "./kit-page.js";
import { WebCasePage } from "./web-case-page.js";
import { ToastCasePage } from "./toast-case-page.js";

/** Room for a modeler that reads a dropped file asynchronously before it opens it. */
const DROP_WAIT_MS = 2000;

/** One drag over the page and the drop state it has to show. */
interface DragCheck {
  readonly files: readonly DropFixture[];
  readonly strings: readonly string[];
  readonly expected: ExpectedDrop;
  /** Names the drag in a problem. */
  readonly context: string;
}

/** What the drop zone case reads on the page: the chrome's container and the problems so far. */
class DropZoneWalk<P extends PageLike> {
  readonly #page: KitPage<P>;
  readonly #root: string;
  readonly #problems: string[] = [];

  constructor(page: KitPage<P>, root: string) {
    this.#page = page;
    this.#root = root;
  }

  get problems(): readonly string[] {
    return this.#problems;
  }

  /** Outside the web host, a file drag shows no drop zone: its files belong to the host. */
  async outsideTheWebApp(host: string): Promise<void> {
    const root = this.#root;
    const facts = await WebCasePage.drag(this.#page, {
      root,
      files: [PROBE_FILE],
      steps: ["dragenter", "dragover"],
    });
    if (facts && (facts.state !== null || facts.zone?.visible)) {
      this.#problems.push(
        `drop-zone: a file drag shows a drop zone in the ${host} host; its files belong to the host (guide §5.2)`,
      );
    }
    await WebCasePage.drag(this.#page, { root, files: [PROBE_FILE], steps: ["dragleave"] });
  }

  /** The drags over the page: one file, two, one under a modal dialog and a text. */
  async drags(fixtures: NonNullable<ShellConformanceHarness<P>["drop"]>): Promise<void> {
    const page = this.#page;
    const root = this.#root;
    const container = (await measureChrome(page, root)).container;
    const { accepted } = fixtures;
    await this.#check(container, {
      files: [accepted],
      strings: [],
      expected: "over",
      context: `a drag of "${accepted.name}"`,
    });
    await this.#check(container, {
      files: [accepted, WebCasePage.secondFile(accepted)],
      strings: [],
      expected: fixtures.multiple ? "over" : "forbidden",
      context: fixtures.multiple ? "a drag of two files (multiple)" : "a drag of two files",
    });
    if (await page.inPage(PageProbes.injectProbe, { root, kind: "modal" })) {
      await this.#check(container, {
        files: [accepted],
        strings: [],
        expected: "forbidden",
        context: "a file drag with a modal dialog open",
      });
    }
    await page.inPage(PageProbes.removeInjectedProbe, null);
    await this.#check(container, {
      files: [],
      strings: ["Conformance text"],
      expected: "none",
      context: "a text drag",
    });
  }

  async #check(container: Size, drag: DragCheck): Promise<void> {
    const { files, strings, expected, context } = drag;
    const page = this.#page;
    const root = this.#root;
    const over = await WebCasePage.drag(page, {
      root,
      files,
      strings,
      steps: ["dragenter", "dragover"],
    });
    if (over) this.#problems.push(...new DropState(over).problems(expected, context, container));
    const left = await WebCasePage.drag(page, { root, files, strings, steps: ["dragleave"] });
    if (left && expected !== "none") {
      this.#problems.push(
        ...new DropState(left).problems("none", `${context}, once it left the page,`, container),
      );
    }
  }

  async onStartScreen(): Promise<boolean> {
    return (
      (await this.#page.inPage(WebProbes.emptyStateProbe, { root: this.#root, work: [] }))?.shown ??
      false
    );
  }

  /** A dropped file outside accept shows a danger toast and opens nothing. */
  async dropRejected(rejected: DropFixture, started: boolean): Promise<void> {
    const page = this.#page;
    const root = this.#root;
    await WebCasePage.drag(page, {
      root,
      files: [rejected],
      steps: ["dragenter", "dragover", "drop"],
    });
    const shown = await page.pollUntil(
      () => new ToastCasePage(page, root).toasts(),
      (facts) => facts?.toasts.some((toast) => toast.status === "danger") ?? false,
      DROP_WAIT_MS,
    );
    if (!shown?.toasts.some((toast) => toast.status === "danger")) {
      this.#problems.push(
        `drop-zone: dropping "${rejected.name}" shows no danger toast (guide §9, or the modeler's onReject)`,
      );
    }
    if (started && !(await this.onStartScreen())) {
      this.#problems.push(
        `drop-zone: dropping "${rejected.name}" opened it; a file outside accept opens nothing`,
      );
    }
    await new ToastCasePage(page, root).dismissAll();
  }

  /** A dropped file of accept is prevented, opens from the start screen, and the zone goes. */
  async dropAccepted(accepted: DropFixture, started: boolean): Promise<void> {
    const page = this.#page;
    const root = this.#root;
    const dropped = await WebCasePage.drag(page, {
      root,
      files: [accepted],
      steps: ["dragenter", "dragover", "drop"],
    });
    if (dropped?.events.find((event) => event.type === "drop")?.defaultPrevented === false) {
      this.#problems.push(
        `drop-zone: the drop of "${accepted.name}" is not prevented, so the browser would open the file`,
      );
    }
    if (started) {
      const opened = await page.pollUntil(
        () => this.onStartScreen(),
        (shown) => !shown,
        DROP_WAIT_MS,
      );
      if (opened)
        this.#problems.push(
          `drop-zone: dropping "${accepted.name}" on the start screen does not open it (the card stays)`,
        );
    }
    const after = await WebCasePage.drag(page, { root, files: [], steps: [] });
    if (after && (after.state !== null || after.zone?.visible)) {
      this.#problems.push("drop-zone: the drop zone still shows after the drop");
    }
  }
}

const PROBE_FILE: DropFixture = {
  name: "conformance.txt",
  type: "text/plain",
  text: "conformance",
};

export const dropZoneCase: ShellConformanceCase = {
  name: "dropZone",
  async run<P extends PageLike>(rawPage: P, harness: ShellConformanceHarness<P>) {
    const page = KitPage.of(rawPage);
    HarnessHooks.of(harness).assertConsistent("dropZone", ["drop", "emptyState"]);
    const root = harness.root ?? DEFAULT_ROOT;
    const size = new CaseSizes(harness.sizes).first();
    const fixtures = harness.drop;
    if (harness.host === "web" && !fixtures) {
      return harness.absent?.includes("drop")
        ? undefined
        : WebCasePage.skipFor("drop", "the drop zone");
    }
    await page.open(harness, { size, requested: LIGHT });
    await page.settle();
    const walk = new DropZoneWalk(page, root);
    if (harness.host !== "web" || !fixtures) {
      await walk.outsideTheWebApp(harness.host);
      return new CaseOutcome("dropZone", harness.host).finish([...walk.problems], []);
    }
    await walk.drags(fixtures);
    const emptyState = harness.show?.emptyState;
    if (emptyState) {
      await emptyState(page.raw);
      await page.settle();
    }
    const started = await walk.onStartScreen();
    if (fixtures.rejected) await walk.dropRejected(fixtures.rejected, started);
    await walk.dropAccepted(fixtures.accepted, started);
    return new CaseOutcome("dropZone", harness.host).finish([...walk.problems], []);
  },
};

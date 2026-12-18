import type { Appearance, Size } from "../core/index.js";
import {
  DEFAULT_SIZES,
  LIGHT,
  SHOWN_ISLANDS,
  assertHooksConsistent,
  finish,
  openHarness,
} from "./case-tools.js";
import { DEFAULT_ROOT } from "./geometry.js";
import type { ShellConformanceCase, ShellConformanceHarness, ToastFixture } from "./harness.js";
import type { PageLike } from "./page.js";
import { inPage, settle } from "./page-tools.js";

const MIRAGON_HOST = "www.miragon.io";

/** Design system §2: the wordmark is at least 96px wide, the comet at least 24px. */
const MIN_WORDMARK_WIDTH = 96;
const MIN_KOMET_WIDTH = 24;

const DARK: Appearance = { theme: "dark" };

const WATERMARK_TOAST: ToastFixture = {
  status: "info",
  text: "Conformance: the toast stack stands clear of the watermark",
  actionLabel: "Undo",
};

export interface WatermarkFacts {
  found: boolean;
  count: number;
  href: string | null;
  target: string | null;
  rel: string | null;
  name: string | null;
  display: string | null;
  visibility: string | null;
  opacity: number;
  box: { x: number; y: number; width: number; height: number } | null;
  wordmarkWidth: number;
  kometWidth: number;
  /** The corners and the centre of the box, each `true` where the watermark itself is hit. */
  reached: { point: string; reached: boolean }[];
  coveredBy: string[];
  rootBox: { width: number; height: number };
}

export const watermarkProbe = ({ root }: { root: string }): WatermarkFacts => {
  const INSET_PX = 3;
  const rootElement = document.querySelector<HTMLElement>(root);
  const all = rootElement?.querySelectorAll<HTMLAnchorElement>('[data-chrome="watermark"]');
  const link = all?.[0];
  const rootRect = rootElement?.getBoundingClientRect();
  const empty: WatermarkFacts = {
    found: false,
    count: all?.length ?? 0,
    href: null,
    target: null,
    rel: null,
    name: null,
    display: null,
    visibility: null,
    opacity: 0,
    box: null,
    wordmarkWidth: 0,
    kometWidth: 0,
    reached: [],
    coveredBy: [],
    rootBox: { width: rootRect?.width ?? 0, height: rootRect?.height ?? 0 },
  };
  if (!link || !rootRect) return empty;
  const rect = link.getBoundingClientRect();
  const style = getComputedStyle(link);
  const width = (selector: string): number =>
    link.querySelector(selector)?.getBoundingClientRect().width ?? 0;
  const points: [string, number, number][] = [
    ["centre", rect.left + rect.width / 2, rect.top + rect.height / 2],
    ["top left", rect.left + INSET_PX, rect.top + INSET_PX],
    ["top right", rect.right - INSET_PX, rect.top + INSET_PX],
    ["bottom left", rect.left + INSET_PX, rect.bottom - INSET_PX],
    ["bottom right", rect.right - INSET_PX, rect.bottom - INSET_PX],
  ];
  const reached = points.map(([point, x, y]) => {
    const hit = document.elementFromPoint(x, y);
    return { point, reached: hit !== null && link.contains(hit) };
  });
  const coveredBy = points.flatMap(([, x, y]) => {
    const hit = document.elementFromPoint(x, y);
    if (!hit || link.contains(hit)) return [];
    return [
      `${hit.tagName.toLowerCase()}${hit.className ? `.${String(hit.getAttribute("class")).split(" ")[0]}` : ""}`,
    ];
  });
  return {
    found: true,
    count: all?.length ?? 1,
    href: link.getAttribute("href"),
    target: link.getAttribute("target"),
    rel: link.getAttribute("rel"),
    name: link.getAttribute("aria-label"),
    display: style.display,
    visibility: style.visibility,
    opacity: Number(style.opacity),
    box: {
      x: rect.left - rootRect.left,
      y: rect.top - rootRect.top,
      width: rect.width,
      height: rect.height,
    },
    wordmarkWidth: width(".cd-shell-watermark-wordmark"),
    kometWidth: width(".cd-shell-watermark-komet"),
    reached,
    coveredBy: [...new Set(coveredBy)],
    rootBox: { width: rootRect.width, height: rootRect.height },
  };
};

/** What the Miragon watermark must be, wherever the chrome puts it (the bpmn.io rule, for Miragon). */
export function watermarkProblems(facts: WatermarkFacts): string[] {
  if (!facts.found) return ['watermark: no [data-chrome="watermark"] in the root'];
  const problems: string[] = [];
  if (facts.count !== 1) problems.push(`watermark: ${facts.count} watermarks, expected one`);
  let host: string | undefined;
  try {
    host = new URL(facts.href ?? "").hostname;
  } catch {
    host = undefined;
  }
  if (host !== MIRAGON_HOST)
    problems.push(`watermark: links to ${facts.href}, not ${MIRAGON_HOST}`);
  if (facts.target !== "_blank") problems.push("watermark: does not open a new tab");
  if (!facts.rel?.split(" ").includes("noopener")) problems.push("watermark: has no rel=noopener");
  if (!facts.name) problems.push("watermark: has no accessible name");
  if (facts.display === "none" || facts.visibility !== "visible" || facts.opacity < 1) {
    problems.push(
      `watermark: not fully visible (display ${facts.display}, visibility ${facts.visibility}, opacity ${facts.opacity})`,
    );
  }
  if (facts.wordmarkWidth < MIN_WORDMARK_WIDTH) {
    problems.push(
      `watermark: the wordmark is ${facts.wordmarkWidth}px wide, below ${MIN_WORDMARK_WIDTH}px`,
    );
  }
  if (facts.kometWidth < MIN_KOMET_WIDTH) {
    problems.push(`watermark: the comet is ${facts.kometWidth}px wide, below ${MIN_KOMET_WIDTH}px`);
  }
  const { box, rootBox } = facts;
  if (
    box &&
    (box.x < 0 ||
      box.y < 0 ||
      box.x + box.width > rootBox.width ||
      box.y + box.height > rootBox.height)
  ) {
    problems.push("watermark: lies partly outside the shell");
  }
  const missed = facts.reached.filter((hit) => !hit.reached).map((hit) => hit.point);
  if (missed.length > 0) {
    problems.push(
      `watermark: covered at its ${missed.join(", ")}${facts.coveredBy.length > 0 ? ` by ${facts.coveredBy.join(", ")}` : ""}`,
    );
  }
  return problems;
}

const watermarkSizes = (harness: ShellConformanceHarness<PageLike>): readonly Size[] =>
  harness.sizes ?? DEFAULT_SIZES;

/**
 * The Miragon watermark of every host (bpmn.io's rule for its own: it stays fully visible and
 * nothing covers it): one link to miragon.io, at every size, in light and dark, and with every
 * island the harness can show (legend, problems, status, inspector, a toast, the start screen).
 */
export const watermarkCase: ShellConformanceCase = {
  name: "watermark",
  async run<P extends PageLike>(page: P, harness: ShellConformanceHarness<P>) {
    assertHooksConsistent("watermark", harness, [...SHOWN_ISLANDS, "toast", "emptyState"]);
    const root = harness.root ?? DEFAULT_ROOT;
    const problems: string[] = [];
    for (const size of watermarkSizes(harness as ShellConformanceHarness<PageLike>)) {
      for (const requested of [LIGHT, DARK]) {
        const at = `${size.width}×${size.height}, ${requested.theme}`;
        await openHarness(page, harness, { size, requested });
        await settle(page);
        const check = async (state: string): Promise<void> => {
          const facts = await inPage(page, watermarkProbe, { root });
          problems.push(
            ...watermarkProblems(facts).map((problem) => `[${at}, ${state}] ${problem}`),
          );
        };
        await check("as opened");
        if (requested !== LIGHT) continue;
        const toast = harness.show?.toast;
        if (toast) {
          await toast(page, WATERMARK_TOAST);
          await settle(page);
          await check("with a toast");
        }
        for (const island of SHOWN_ISLANDS) {
          const show = harness.show?.[island];
          if (!show) continue;
          await show(page);
          await settle(page);
          await check(`after show.${island}`);
        }
        const emptyState = harness.show?.emptyState;
        if (emptyState) {
          await emptyState(page);
          await settle(page);
          await check("after show.emptyState");
        }
      }
    }
    return finish("watermark", harness.host, problems, []);
  },
};

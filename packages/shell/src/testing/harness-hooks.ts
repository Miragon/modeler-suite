import { SHOWN_ISLANDS } from "./case-tools.js";
import { CaseOutcome } from "./case-outcome.js";
import type { AbsentFeature, ShellConformanceHarness, ShellSkip, ShowHook } from "./harness.js";
import type { PageLike } from "./page.js";

/** What a harness feeds the kit: its hooks, those it declares absent and those it leaves out. */
export class HarnessHooks<P extends PageLike> {
  private constructor(private readonly harness: ShellConformanceHarness<P>) {}

  static of<P extends PageLike>(harness: ShellConformanceHarness<P>): HarnessHooks<P> {
    return new HarnessHooks(harness);
  }

  /** A hook the harness both gives and lists as absent is a contradiction in the harness itself. */
  contradictions(hooks: readonly AbsentFeature[]): string[] {
    const harness = this.harness;
    return hooks
      .filter((hook) =>
        hook === "drop" || hook === "labelEditor"
          ? harness.absent?.includes(hook) && harness[hook]
          : hook !== "problemSelection" &&
            hook !== "canvasMenuAction" &&
            harness.absent?.includes(hook) &&
            harness.show?.[hook],
      )
      .map((hook) =>
        hook === "drop" || hook === "labelEditor"
          ? `harness: absent lists "${hook}", but harness.${hook} is given`
          : `harness: absent lists "${hook}", but show.${hook} is given`,
      );
  }

  /** A harness that gives a hook it also declares absent contradicts itself: fail before opening anything. */
  assertConsistent(caseName: string, hooks: readonly AbsentFeature[]): void {
    const problems = this.contradictions(hooks);
    if (problems.length > 0) throw new CaseOutcome(caseName, this.harness.host).error(problems);
  }

  /** A hook that is neither given nor declared absent. */
  unfed(hook: ShowHook): boolean {
    return !this.harness.show?.[hook] && !this.harness.absent?.includes(hook);
  }

  /** One skip per island hook neither given nor declared absent, with what it would have verified. */
  missing(what: string): ShellSkip[] {
    return SHOWN_ISLANDS.filter((island) => this.unfed(island)).map((island) => ({
      hook: island,
      reason: `show.${island} is undefined: ${what} of the ${island} island not verified`,
    }));
  }

  /**
   * The web column's hooks a case needs, each with what it would have verified: the start screen
   * and the toasts, both in the web app only (the IDE and the embedding host own all feedback,
   * guide §5.2, §13.5).
   */
  webSkips(hooks: Partial<Record<"toast" | "emptyState", string>>): ShellSkip[] {
    if (this.harness.host !== "web") return [];
    return (Object.entries(hooks) as Array<["toast" | "emptyState", string]>)
      .filter(([hook]) => this.unfed(hook))
      .map(([hook, what]) => ({ hook, reason: `show.${hook} is undefined: ${what} not verified` }));
  }
}

export interface PullRequest {
  number: number;
  title: string;
  body: string;
  commits: string[];
}

export interface BreakingChangeReport {
  hasOverride: boolean;
  changelogEntries: number;
  declaredByCommits: string[];
  expected: string[];
  released: string[];
  emptyNotes: number;
  lost: string[];
  complete: boolean;
}

/** A pull request as its squash merge puts it on main, and what release-please keeps of it there. */
export declare class SquashedPullRequest {
  constructor(pullRequest: Omit<PullRequest, "body"> & Partial<Pick<PullRequest, "body">>);
  get commitMessage(): string;
  breakingChangeReport(): BreakingChangeReport;
}

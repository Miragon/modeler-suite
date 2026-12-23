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

export declare class SquashedPullRequest {
  constructor(pullRequest: Omit<PullRequest, "body"> & Partial<Pick<PullRequest, "body">>);
  get commitMessage(): string;
  breakingChangeReport(): BreakingChangeReport;
}

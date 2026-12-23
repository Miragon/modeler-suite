// Fails a pull request whose breaking changes would not all reach CHANGELOG.md and the GitHub
// release once it is squash-merged. CI passes the pull_request event; locally:
//   npm run check:release-notes -- <pull request number>
import { readFileSync } from "node:fs";
import { SquashedPullRequest } from "./breaking-changes.mjs";

/**
 * The pull requests of one repository, read from the GitHub API.
 */
class GitHubPullRequests {
  #repositoryUrl;
  #token;

  constructor({ apiUrl, repository, token }) {
    this.#repositoryUrl = `${apiUrl}/repos/${repository}`;
    this.#token = token;
  }

  pullRequest(number) {
    return this.#get(`/pulls/${number}`);
  }

  async commitMessages(number) {
    const messages = [];
    for (let page = 1; ; page += 1) {
      const commits = await this.#get(`/pulls/${number}/commits?per_page=100&page=${page}`);
      messages.push(...commits.map((commit) => commit.commit.message));
      if (commits.length < 100) return messages;
    }
  }

  async #get(path) {
    const response = await fetch(`${this.#repositoryUrl}${path}`, {
      headers: {
        accept: "application/vnd.github+json",
        ...(this.#token ? { authorization: `Bearer ${this.#token}` } : {}),
      },
    });
    if (!response.ok) {
      throw new Error(`GitHub API ${path}: ${response.status} ${response.statusText}`);
    }
    return response.json();
  }
}

/**
 * What the check tells the author of a pull request: that every breaking change is released, or
 * which are lost and how to fix the description.
 */
class ReleaseNotesVerdict {
  #number;
  #report;

  constructor(number, report) {
    this.#number = number;
    this.#report = report;
  }

  get passes() {
    return this.#report.complete;
  }

  toString() {
    return this.passes ? this.#success : this.#failure;
  }

  get #source() {
    return this.#report.hasOverride ? "its BEGIN_COMMIT_OVERRIDE block" : "its commits";
  }

  get #success() {
    const { expected } = this.#report;
    return expected.length === 0
      ? `#${this.#number}: no breaking change in ${this.#source}.`
      : `#${this.#number}: release-please writes all ${expected.length} breaking change(s) of ${this.#source} into CHANGELOG.md and the release notes.`;
  }

  get #failure() {
    const { expected, released } = this.#report;
    return [
      `#${this.#number} declares ${expected.length} breaking change(s) in ${this.#source}; release-please would write ${released.length} into CHANGELOG.md and the release notes.`,
      ...this.#findings,
      "",
      ...this.#instructions,
    ].join("\n");
  }

  get #findings() {
    const { hasOverride, changelogEntries, emptyNotes, lost, expected, declaredByCommits } =
      this.#report;
    const lines = [];
    if (hasOverride && changelogEntries === 0) {
      lines.push(
        "release-please finds no conventional commit after BEGIN_COMMIT_OVERRIDE, so the pull request would vanish from CHANGELOG.md. It reads everything after the first BEGIN_COMMIT_OVERRIDE in the description: name the markers nowhere else.",
      );
    }
    if (emptyNotes > 0) {
      lines.push(
        `${emptyNotes} of them would be an empty bullet: release-please keeps a BREAKING CHANGE footer's text only when it starts on the footer's own line.`,
      );
    }
    if (lost.length > 0) {
      lines.push("Lost:", ...this.#listed(lost));
    }
    if (expected.length < declaredByCommits.length) {
      lines.push(
        `Its commits declare ${declaredByCommits.length}, and the block needs a BREAKING CHANGE footer for each:`,
        ...this.#listed(declaredByCommits),
      );
    }
    return lines;
  }

  get #instructions() {
    return [
      `${this.#report.hasOverride ? "Fix the" : "Add a"} BEGIN_COMMIT_OVERRIDE … END_COMMIT_OVERRIDE block in the pull request's description:`,
      "one message per breaking change, each with its own one-paragraph BREAKING CHANGE footer whose text",
      'starts on the footer\'s line, and no `!` in its header (docs/ci-and-releases.md, "BEGIN_COMMIT_OVERRIDE").',
      "The check reruns when you save the description.",
    ];
  }

  #listed(changes) {
    return changes.map(
      (text) => `- ${text || "(a BREAKING CHANGE footer with no text on its own line)"}`,
    );
  }
}

const event = process.env.GITHUB_EVENT_PATH
  ? JSON.parse(readFileSync(process.env.GITHUB_EVENT_PATH, "utf8"))
  : {};
const number = Number(process.argv[2] ?? event.pull_request?.number);
if (!Number.isInteger(number) || number <= 0) {
  console.error("Usage: npm run check:release-notes -- <pull request number>");
  process.exit(2);
}

const gitHub = new GitHubPullRequests({
  apiUrl: process.env.GITHUB_API_URL ?? "https://api.github.com",
  repository: process.env.GITHUB_REPOSITORY ?? "Miragon/modeler-suite",
  token: process.env.GITHUB_TOKEN,
});
// The event carries the description as the edit that triggered this run left it.
const { title, body } =
  event.pull_request?.number === number ? event.pull_request : await gitHub.pullRequest(number);
const commits = await gitHub.commitMessages(number);
const pullRequest = new SquashedPullRequest({ number, title, body: body ?? "", commits });

const verdict = new ReleaseNotesVerdict(number, pullRequest.breakingChangeReport());
if (verdict.passes) {
  console.log(verdict.toString());
} else {
  console.error(verdict.toString());
  process.exitCode = 1;
}

// release-please writes CHANGELOG.md and the GitHub release from one breaking note per
// conventional-commit message. A squash commit is one message, so of all the BREAKING CHANGE
// footers its commits carry only one reaches the release (as a rule the first), and a
// `type(scope)!:` line inside it counts for nothing. This module asks release-please's own parser,
// at the version the Release workflow's action bundles, what it keeps of a pull request once it is
// squash-merged.
import { parseConventionalCommits } from "release-please/build/src/commit.js";

const BREAKING_FOOTER = /^BREAKING[ -]CHANGE:[ \t]*(.*)$/;
const BREAKING_HEADER = /^[\w-]+(?:\([^()]*\))?!:[ \t]*(.+)$/;
const CO_AUTHOR_TRAILER = /^co-authored-by:[ \t]*(.+)$/i;

/**
 * One breaking change as a commit message declares it: its whole text, and the summary a release
 * note of it starts with.
 */
class BreakingChange {
  constructor(lines) {
    this.summary = BreakingChange.normalize(lines.find((line) => line.trim() !== "") ?? "");
    this.text = BreakingChange.normalize(lines.join(" "));
  }

  static normalize(text) {
    return text.replace(/\s+/g, " ").trim();
  }

  // A note starts with its footer's first line; the rest of the paragraph may be cut or joined
  // differently, depending on where release-please found the footer. release-please keeps a footer's
  // text only when it starts on the footer's own line: otherwise the note is an empty bullet, or
  // missing when nothing follows the footer, so an empty note or summary never counts as written.
  isWrittenAs(note) {
    return this.summary !== "" && note.startsWith(this.summary);
  }
}

/**
 * A commit message, or an override block of several, read for the breaking changes it declares.
 */
class CommitMessage {
  #lines;

  constructor(text) {
    this.#lines = text.split(/\r?\n/);
  }

  get subject() {
    return this.#lines[0];
  }

  get body() {
    return this.#lines.slice(1);
  }

  get coAuthors() {
    return this.#lines.flatMap((line) => line.match(CO_AUTHOR_TRAILER)?.[1].trim() || []);
  }

  get breakingChanges() {
    const footers = this.breakingFooters;
    if (footers.length > 0) return footers;
    const subject = this.subject.match(BREAKING_HEADER)?.[1];
    return subject ? [new BreakingChange([subject])] : [];
  }

  get breakingFooters() {
    const paragraphs = [];
    let paragraph;
    for (const line of this.#lines) {
      const footer = line.match(BREAKING_FOOTER);
      if (footer) {
        paragraph = [footer[1]];
        paragraphs.push(paragraph);
      } else if (line.trim() === "") {
        paragraph = undefined;
      } else {
        paragraph?.push(line);
      }
    }
    return paragraphs.map((lines) => new BreakingChange(lines));
  }
}

/**
 * A pull request as its squash merge puts it on main, and what release-please keeps of it there.
 */
export class SquashedPullRequest {
  #number;
  #title;
  #body;
  #commits;

  constructor({ number, title, body = "", commits }) {
    this.#number = number;
    this.#title = title;
    this.#body = body;
    this.#commits = commits;
  }

  // Mirrors the repository's squash settings (title: the pull request's, or a single commit's own;
  // message: the commit messages), so the check parses the very text the merge will write.
  get commitMessage() {
    if (this.#commits.length === 1) {
      const { subject, body } = new CommitMessage(this.#commits[0]);
      return [`${subject} (#${this.#number})`, ...body].join("\n");
    }
    const messages = this.#commits.map((message) => `* ${message.trim()}`).join("\n\n");
    return `${this.#title} (#${this.#number})\n\n${messages}${this.#coAuthorTrailer}`;
  }

  breakingChangeReport() {
    const override = this.#commitOverride;
    const hasOverride = override !== "";
    const declaredByCommits = this.#commits.flatMap(
      (message) => new CommitMessage(message).breakingChanges,
    );
    const expected = hasOverride ? new CommitMessage(override).breakingFooters : declaredByCommits;
    const commits = this.#releasedCommits();
    const released = commits.flatMap((commit) =>
      commit.notes.filter((note) => note.title === "BREAKING CHANGE").map((note) => note.text),
    );
    const lost = this.#unreleased(expected, released);
    const emptyNotes = released.filter((note) => BreakingChange.normalize(note) === "").length;
    return {
      hasOverride,
      changelogEntries: commits.length,
      declaredByCommits: declaredByCommits.map((change) => change.text),
      expected: expected.map((change) => change.text),
      released,
      emptyNotes,
      lost: lost.map((change) => change.text),
      complete:
        (!hasOverride || commits.length > 0) &&
        lost.length === 0 &&
        emptyNotes === 0 &&
        expected.length >= declaredByCommits.length,
    };
  }

  get #coAuthorTrailer() {
    const coAuthors = new Map();
    for (const coAuthor of this.#commits.flatMap((text) => new CommitMessage(text).coAuthors)) {
      const key = coAuthor.toLowerCase();
      if (!coAuthors.has(key)) coAuthors.set(key, coAuthor);
    }
    if (coAuthors.size === 0) return "";
    const trailers = [...coAuthors.values()].map((coAuthor) => `Co-authored-by: ${coAuthor}`);
    return `\n\n---------\n\n${trailers.join("\n")}`;
  }

  // Cut the way release-please's preprocessCommitMessage cuts it, so an override the release would
  // ignore is ignored here too.
  get #commitOverride() {
    const [, afterMarker = ""] = this.#body.split("BEGIN_COMMIT_OVERRIDE");
    return afterMarker.split("END_COMMIT_OVERRIDE")[0].trim();
  }

  #releasedCommits() {
    const squashCommit = {
      sha: "squash",
      message: this.commitMessage,
      files: [],
      pullRequest: {
        number: this.#number,
        title: this.#title,
        body: this.#body,
        headBranchName: "",
        baseBranchName: "main",
        labels: [],
        files: [],
      },
    };
    const silent = () => undefined;
    return parseConventionalCommits([squashCommit], {
      error: silent,
      warn: silent,
      info: silent,
      debug: silent,
      trace: silent,
    });
  }

  #unreleased(expected, released) {
    const remaining = released.map(BreakingChange.normalize);
    const missing = new Set(expected);
    // Longest first, so a summary that starts another one cannot take that one's note.
    for (const change of [...expected].sort((a, b) => b.summary.length - a.summary.length)) {
      const index = remaining.findIndex((note) => change.isWrittenAs(note));
      if (index !== -1) {
        remaining.splice(index, 1);
        missing.delete(change);
      }
    }
    return expected.filter((change) => missing.has(change));
  }
}

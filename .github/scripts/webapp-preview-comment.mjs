// The one comment of a pull request that lists its web app previews, written once and updated on
// every push.
//   node .github/scripts/webapp-preview-comment.mjs <folder with one file per preview: its URL>
//     WEBAPPS                          JSON array of the modelers whose web app is previewed
//     COMMIT                           the commit the previews are built from
//     GITHUB_REPOSITORY, PULL_REQUEST  where the comment goes
//     GH_TOKEN                         a token that may write to pull requests
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const MARKER = "<!-- webapp-previews -->";

/**
 * The previews of one commit, as the comment lists them.
 */
class WebappPreviews {
  #modelers;
  #commit;
  #urlFolder;

  constructor({ modelers, commit, urlFolder }) {
    this.#modelers = modelers;
    this.#commit = commit;
    this.#urlFolder = urlFolder;
  }

  toMarkdown() {
    return [
      "### Web app previews",
      "",
      "| Modeler | Preview |",
      "| --- | --- |",
      ...this.#modelers.map((modeler) => `| ${modeler} | ${this.#previewOf(modeler)} |`),
      "",
      `Built from ${this.#commit}.`,
    ].join("\n");
  }

  #previewOf(modeler) {
    const urlFile = join(this.#urlFolder, modeler);
    return existsSync(urlFile)
      ? readFileSync(urlFile, "utf8").trim()
      : "not deployed, see the CI run";
  }
}

/**
 * The comment of a pull request that carries the marker, of which there is at most one.
 */
class MarkedComment {
  #repository;
  #pullRequest;

  constructor({ repository, pullRequest }) {
    this.#repository = repository;
    this.#pullRequest = pullRequest;
  }

  write(text) {
    const body = `${MARKER}\n${text}`;
    const existing = this.#existingId();
    const target = existing
      ? ["--method", "PATCH", `repos/${this.#repository}/issues/comments/${existing}`]
      : ["--method", "POST", this.#comments];
    this.#github([...target, "--input", "-", "--silent"], JSON.stringify({ body }));
    return body;
  }

  get #comments() {
    return `repos/${this.#repository}/issues/${this.#pullRequest}/comments`;
  }

  #existingId() {
    const own = `.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("${MARKER}"))) | .id`;
    return this.#github([this.#comments, "--paginate", "--jq", own]).split("\n")[0];
  }

  #github(args, input) {
    return execFileSync("gh", ["api", ...args], { encoding: "utf8", input });
  }
}

const { WEBAPPS, COMMIT, GITHUB_REPOSITORY, PULL_REQUEST } = process.env;
const previews = new WebappPreviews({
  modelers: JSON.parse(WEBAPPS),
  commit: COMMIT,
  urlFolder: process.argv[2],
});
const comment = new MarkedComment({ repository: GITHUB_REPOSITORY, pullRequest: PULL_REQUEST });
console.log(comment.write(previews.toMarkdown()));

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
const { WEBAPPS, COMMIT, GITHUB_REPOSITORY, PULL_REQUEST } = process.env;
const urlFolder = process.argv[2];

function previewOf(modeler) {
  const urlFile = join(urlFolder, modeler);
  return existsSync(urlFile)
    ? readFileSync(urlFile, "utf8").trim()
    : "not deployed, see the CI run";
}

const body = [
  MARKER,
  "### Web app previews",
  "",
  "| Modeler | Preview |",
  "| --- | --- |",
  ...JSON.parse(WEBAPPS).map((modeler) => `| ${modeler} | ${previewOf(modeler)} |`),
  "",
  `Built from ${COMMIT}.`,
].join("\n");

const github = (args, input) => execFileSync("gh", ["api", ...args], { encoding: "utf8", input });

const comments = `repos/${GITHUB_REPOSITORY}/issues/${PULL_REQUEST}/comments`;
const ownComment = `.[] | select(.user.login == "github-actions[bot]" and (.body | startswith("${MARKER}"))) | .id`;
const [existing] = github([comments, "--paginate", "--jq", ownComment]).split("\n");
const target = existing
  ? ["--method", "PATCH", `repos/${GITHUB_REPOSITORY}/issues/comments/${existing}`]
  : ["--method", "POST", comments];
github([...target, "--input", "-", "--silent"], JSON.stringify({ body }));
console.log(body);

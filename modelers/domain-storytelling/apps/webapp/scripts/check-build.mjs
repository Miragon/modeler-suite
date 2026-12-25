// Checks what the production build must carry and the dev server never shows: the mode markup
// written into index.html by the Vite plugin (guide §13.3), the renderer's stylesheet with the
// vendored tokens, the Lucide/Feather licence comment of the shell (its THIRD_PARTY_NOTICES), and
// egon-core's GPL: the legal comment that names it, the licence text and the notices beside the page
// (every package the page bundles, egon-core's runtime dependencies among them, egon-core's own
// notices and the bpmn icon font its stylesheet inlines), and the licence in the listing's JSON-LD.
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { webListingBuildProblems } from "@miragon/modeler-shell/core";

const GPL_URL = "https://spdx.org/licenses/GPL-3.0-or-later.html";

const dist = new URL("../dist/", import.meta.url).pathname;
const html = readFileSync(join(dist, "index.html"), "utf8");
const files = readdirSync(dist);
const assets = readdirSync(join(dist, "assets"));
const scripts = assets
  .filter((name) => name.endsWith(".js"))
  .map((name) => readFileSync(join(dist, "assets", name), "utf8"));
const styles = assets
  .filter((name) => name.endsWith(".css"))
  .map((name) => readFileSync(join(dist, "assets", name), "utf8"))
  .join("\n");

const problems = [];
if (html.includes("<!-- miragon-mode -->"))
  problems.push("index.html still has the mode placeholder");
if (!/<meta name="theme-color" content="#[0-9A-Fa-f]{6}"/.test(html)) {
  problems.push("index.html has no theme-color with a colour from the tokens");
}
if (!html.includes("prefers-contrast")) problems.push("index.html has no contrast line");
if (!html.includes('class="cd-shell-document"'))
  problems.push('<html> lacks class="cd-shell-document"');
if (!html.includes(`"license":"${GPL_URL}"`)) {
  problems.push(`the JSON-LD does not name the GPL (${GPL_URL})`);
}
for (const [what, marker] of [
  ["the vendored tokens", "--cd-shell-rand:"],
  ["the renderer's stylesheet", ".domain-storytelling"],
  ["egon-core's stylesheet", ".djs-container"],
]) {
  if (!styles.includes(marker)) problems.push(`no stylesheet of the bundle carries ${what}`);
}
const LICENCE_COMMENTS = {
  "@miragon/modeler-shell": /@miragon\/modeler-shell icon geometry[\s\S]{0,120}@license ISC/,
  "egon-core": /bundles egon-core[\s\S]{0,160}@license GPL-3\.0-or-later/,
};
for (const [source, comment] of Object.entries(LICENCE_COMMENTS)) {
  if (!scripts.some((script) => comment.test(script))) {
    problems.push(`no bundle keeps the @license comment of ${source}`);
  }
}
for (const [file, markers] of [
  ["LICENSE.txt", ["GNU GENERAL PUBLIC LICENSE"]],
  [
    "THIRD_PARTY_NOTICES.txt",
    [
      "egon-core bundled dependency notices",
      "SIL OPEN FONT LICENSE",
      "## egon-core ",
      "## dompurify ",
      "## diagram-js ",
      "## preact ",
    ],
  ],
]) {
  if (!files.includes(file)) {
    problems.push(`the build has no ${file}`);
    continue;
  }
  const text = readFileSync(join(dist, file), "utf8");
  for (const marker of markers.filter((marker) => !text.includes(marker))) {
    problems.push(`${file} does not hold what it should (${marker})`);
  }
}
problems.push(...webListingBuildProblems(html, files));

if (problems.length > 0) {
  console.error(`apps/webapp build check failed:\n- ${problems.join("\n- ")}`);
  process.exit(1);
}
console.log(
  "apps/webapp build check: the listing's head and files, mode markup, stylesheets, licence comments and egon-core's licence files present",
);

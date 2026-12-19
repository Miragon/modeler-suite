// Writes THIRD_PARTY_NOTICES.md for the web app, which its build ships beside the page as
// THIRD_PARTY_NOTICES.txt: the license of every npm package the page bundles (egon-core's runtime
// dependencies among them), the Lucide icons the shell inlines, and what egon-core's build put into
// its own files: its bundled dependencies (its THIRD_PARTY_NOTICES.txt) and the bpmn icon font its
// stylesheet inlines. With `--check` it fails when the committed file is stale, which the unit test
// runs. esbuild reads the page's module graph as Vite bundles it, through the same aliases.
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ThirdPartyNotices } from "../../../../../tooling/third-party-notices.mjs";

const app = resolve(fileURLToPath(import.meta.url), "../..");
const modeler = resolve(app, "../..");

// Inlined as geometry (no npm dependency), so not visible in the metafile.
const LUCIDE = `## Lucide (lucide-static 1.59.0)

The chrome icons (\`@miragon/modeler-shell\`) are Lucide icons, copied into the sources.

ISC License

Copyright (c) 2026 Lucide Icons and Contributors

Permission to use, copy, modify, and/or distribute this software for any
purpose with or without fee is hereby granted, provided that the above
copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES
WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF
MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR
ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES
WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN
ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF
OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.

The icons \`check\`, \`circle-x\` (Feather's \`x-circle\`), \`maximize\`, \`minus\`, \`plus\`, \`trash\`,
\`triangle-alert\` (Feather's \`alert-triangle\`) and \`x\` are derived from the Feather project:

The MIT License (MIT)

Copyright (c) 2013-present Cole Bemis

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

const resolveFromApp = createRequire(import.meta.url).resolve;

// egon-core's stylesheet inlines the bpmn icon font (a build-time dependency of egon-core, so no
// package of it is installed here): its license as bpmn-font 0.13.0 ships it, kept in the renderer,
// whose stylesheet brings egon-core's in, for the web app's notices too.
const bpmnFontLicence = readFileSync(
  resolveFromApp("@miragon/domain-storytelling-renderer/licences/bpmn-font.txt"),
  "utf8",
).trimEnd();
const BPMN_FONT = `## bpmn-font 0.13.0 (SIL Open Font License 1.1)

The palette and context pad icons of egon-core's stylesheet (\`egon-core/style.css\`) are glyphs of
the bpmn icon font, inlined into the stylesheet.

\`\`\`text
${bpmnFontLicence}
\`\`\`
`;

const egonCore = dirname(
  createRequire(resolveFromApp("@miragon/domain-storytelling-renderer/package.json")).resolve(
    "egon-core/package.json",
  ),
);
const egonCoreBundled = readFileSync(join(egonCore, "dist/THIRD_PARTY_NOTICES.txt"), "utf8")
  .replace(/\r\n?/g, "\n")
  .trim();
/** What egon-core's build bundled into its files, as its own notices list it. */
const EGON_CORE_BUNDLED = `## Bundled in egon-core\n\negon-core's own build bundles the following, as its \`dist/THIRD_PARTY_NOTICES.txt\` lists it.\n\n\`\`\`text\n${egonCoreBundled}\n\`\`\`\n`;

const alias = {
  "@miragon/domain-storytelling-renderer/style.css": resolve(
    modeler,
    "packages/renderer/src/style/domain-storytelling.css",
  ),
  "@miragon/domain-storytelling-renderer": resolve(modeler, "packages/renderer/src/index.ts"),
  "@miragon/domain-storytelling-schema-model/notation": resolve(
    modeler,
    "packages/schema-model/src/notation/index.ts",
  ),
  "@miragon/domain-storytelling-schema-model": resolve(
    modeler,
    "packages/schema-model/src/index.ts",
  ),
};

const page = {
  entryPoints: [join(app, "src/main.ts")],
  bundle: true,
  outdir: join(app, "dist"),
  alias,
  platform: "browser",
  format: "esm",
  target: "es2022",
  loader: { ".woff2": "file", ".woff": "file", ".ttf": "file", ".svg": "file", ".png": "file" },
  define: { __START_SCREEN__: "{}" },
};

const notices = new ThirdPartyNotices({
  app,
  product: "Domain Storytelling Modeler",
  kind: "web app",
  workspace: "apps/webapp",
  builds: [page],
  copiedWorks: [LUCIDE, BPMN_FONT, EGON_CORE_BUNDLED],
  // egon-core's dist carries align-to-origin's code, which its own notices leave out.
  inlinedPackages: { "egon-core": ["@bpmn-io/align-to-origin"] },
});
await notices.writeOrCheck(process.argv.slice(2));

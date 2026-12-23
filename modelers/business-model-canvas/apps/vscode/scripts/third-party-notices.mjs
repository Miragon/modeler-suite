// Writes THIRD_PARTY_NOTICES.md for the VSIX; with `--check` it fails when the committed file is
// stale, which the unit test runs.
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { alias, editorBundle } from "business-model-canvas-ide-editor/esbuild";
import { ThirdPartyNotices } from "../../../../../tooling/third-party-notices.mjs";

const app = resolve(fileURLToPath(import.meta.url), "../..");

// Inlined as geometry (no npm dependency), so not visible in the metafile.
const LUCIDE = `## Lucide (lucide-react 1.61.0 and lucide-static 1.59.0 icon nodes)

The palette tool, context pad and note icons (\`@miragon/business-model-canvas-renderer\`) and the chrome icons
(\`@miragon/modeler-shell\`) are Lucide icons, copied into the sources.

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

const shared = {
  bundle: true,
  outdir: join(app, "dist"),
  alias,
  plugins: editorBundle.plugins,
};
const host = {
  ...shared,
  entryPoints: [join(app, "src/extension.ts")],
  platform: "node",
  format: "cjs",
  external: ["vscode"],
};
const web = {
  ...shared,
  entryPoints: [join(app, "src/webview/main.ts")],
  platform: "browser",
  format: "iife",
  loader: { ".woff2": "file", ".woff": "file", ".ttf": "file" },
};

const notices = new ThirdPartyNotices({
  app,
  product: "Business Model Canvas Modeler",
  builds: [host, web],
  copiedWorks: [LUCIDE],
});
await notices.writeOrCheck(process.argv.slice(2));

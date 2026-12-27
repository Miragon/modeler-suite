const { cruiseOptions } = require("../../tooling/dependency-cruiser.cjs");

/**
 * The layers of @miragon/modeler-shell: `core` innermost, `dom` on it, `diagram-js` and `export`
 * beside each other, `ide` on `diagram-js`, then the hosts: `web` (a modeler's whole web app, on
 * `diagram-js` and `export`), `vscode` (its extension side in Node, its webview side a page) and
 * `orca` (a page on the VS Code webview). `testing` comes last. A
 * folder is used through its index.ts only; `vscode` and `orca` through the index of each side.
 */
const foldersBut = (...allowed) => `^src/(?!(${allowed.join("|")})/)[^/]+/`;

module.exports = {
  forbidden: [
    {
      name: "core-is-innermost",
      comment:
        "core imports nothing outside itself, no other folder, no package and no Node module: " +
        "it compiles without the DOM library and runs on every host.",
      severity: "error",
      from: { path: "^src/core/" },
      to: { pathNot: "^src/core/" },
    },
    {
      name: "dom-on-core",
      comment: "dom, the chrome of mountShell, builds on core alone.",
      severity: "error",
      from: { path: "^src/dom/" },
      to: { path: foldersBut("dom", "core") },
    },
    {
      name: "diagram-js-on-dom",
      comment: "diagram-js connects a diagram-js canvas to the chrome: core and dom only.",
      severity: "error",
      from: { path: "^src/diagram-js/" },
      to: { path: foldersBut("diagram-js", "dom", "core") },
    },
    {
      name: "export-on-core",
      comment: "export (PNG and SVG) stands beside the chrome: core only, never dom.",
      severity: "error",
      from: { path: "^src/export/" },
      to: { path: foldersBut("export", "core") },
    },
    {
      name: "ide-below-hosts",
      comment: "ide, the editor an IDE hosts, knows no host: never vscode, orca or testing.",
      severity: "error",
      from: { path: "^src/ide/" },
      to: { path: foldersBut("ide", "diagram-js", "dom", "core") },
    },
    {
      name: "web-on-diagram-js-and-export",
      comment:
        "web, a modeler's web app, builds on diagram-js and export: never ide, vscode, orca or testing.",
      severity: "error",
      from: { path: "^src/web/" },
      to: { path: foldersBut("web", "export", "diagram-js", "dom", "core") },
    },
    {
      name: "vscode-extension-without-page",
      comment:
        "The extension side and the protocol it shares with the webview run in VS Code's " +
        "extension host (Node): core only, never the webview side or another folder with a page.",
      severity: "error",
      from: { path: "^src/vscode/", pathNot: "^src/vscode/webview/" },
      to: { path: [foldersBut("vscode", "core"), "^src/vscode/webview/"] },
    },
    {
      name: "vscode-webview-is-a-page",
      comment: "The webview side is a page: never the extension side, orca or testing.",
      severity: "error",
      from: { path: "^src/vscode/webview/" },
      to: {
        path: [foldersBut("vscode", "ide", "diagram-js", "dom", "core"), "^src/vscode/extension/"],
      },
    },
    {
      name: "orca-on-vscode-webview",
      comment: "orca is a page on the VS Code webview: never the extension side or testing.",
      severity: "error",
      from: { path: "^src/orca/" },
      to: {
        path: [
          foldersBut("orca", "vscode", "ide", "diagram-js", "dom", "core"),
          "^src/vscode/extension/",
        ],
      },
    },
    {
      name: "testing-last",
      comment: "Only testing and its entries import testing.",
      severity: "error",
      from: { path: "^src/", pathNot: "^src/testing([-/.])" },
      to: { path: "^src/testing/" },
    },
    {
      name: "drivers-only-in-their-entries",
      comment:
        "The smoke drivers of VS Code and Orca load optional peers: only their own entries " +
        "import them, so no other entry asks for those peers.",
      severity: "error",
      from: {
        path: "^src/",
        pathNot: "^src/testing(-(vscode|orca)-electron\\.ts$|/(vscode|orca)-electron/)",
      },
      to: { path: "^src/testing/(vscode|orca)-electron/" },
    },
    {
      name: "folder-public-api",
      comment:
        "Another folder is used through its index.ts only, vscode and orca through the index of " +
        "each side.",
      severity: "error",
      from: { path: "^src/([^/]+)/" },
      to: {
        path: "^src/[^/]+/",
        pathNot: [
          "^src/$1/",
          "^src/(core|dom|diagram-js|export|ide|testing)/index\\.ts$",
          "^src/(vscode/(extension|webview)|orca/webview)/index\\.ts$",
        ],
      },
    },
    {
      name: "no-circular",
      comment: "No circular dependencies.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
    {
      name: "no-folder-cycle",
      comment: "F2: the graph of folders has no cycle, not only the graph of files.",
      severity: "error",
      scope: "folder",
      from: {},
      to: { circular: true },
    },
  ],
  // A test beside the sources may reach into the module it tests.
  options: {
    ...cruiseOptions,
    exclude: { path: "\\.test\\.ts$" },
  },
};

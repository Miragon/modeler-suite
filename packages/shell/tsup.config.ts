import { copyFile, mkdir } from "node:fs/promises";
import { defineConfig } from "tsup";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
      core: "src/core.ts",
      "diagram-js": "src/diagram-js.ts",
      ide: "src/ide.ts",
      "vscode-extension": "src/vscode-extension.ts",
      "vscode-webview": "src/vscode-webview.ts",
      "orca-webview": "src/orca-webview.ts",
      export: "src/export.ts",
      web: "src/web.ts",
      testing: "src/testing.ts",
      "testing-vscode-stub": "src/testing-vscode-stub.ts",
      "testing-orca-stub": "src/testing-orca-stub.ts",
      "testing-vscode-electron": "src/testing-vscode-electron.ts",
      "testing-orca-electron": "src/testing-orca-electron.ts",
      "testing-webview-bundle": "src/testing-webview-bundle.ts",
      "testing-orca-editor-bundle": "src/testing-orca-editor-bundle.ts",
    },
    format: ["esm", "cjs"],
    sourcemap: true,
    // openWebviewBundle finds the stub's script next to itself through import.meta.url, in CJS too
    shims: true,
    // the builds below run in parallel; cleaning their output here would race them
    clean: [
      "**/*",
      "!shell.css",
      "!vscode-docker.js*",
      "!orca-docker.js*",
      "!testing-vscode-stub-script.global.js*",
      "!testing-orca-stub-script.global.js*",
    ],
    // tsc emits no declaration for a .d.ts of the sources, which the extension's declarations name
    onSuccess: async () => {
      await mkdir("dist/vscode/design-iq", { recursive: true });
      await copyFile(
        "src/vscode/design-iq/design-iq-api.d.ts",
        "dist/vscode/design-iq/design-iq-api.d.ts",
      );
    },
  },
  {
    entry: { shell: "src/shell.css" },
    clean: false,
  },
  {
    // the VS Code stub as one classic script, which a page under the webview CSP loads by its nonce
    entry: {
      "testing-vscode-stub-script": "src/testing-vscode-stub-script.ts",
      "testing-orca-stub-script": "src/testing-orca-stub-script.ts",
    },
    format: ["iife"],
    platform: "browser",
    target: "es2022",
    sourcemap: true,
    clean: false,
  },
  {
    // the bin: one self-contained ESM file, its shebang kept by esbuild
    entry: {
      "vscode-docker": "src/testing/vscode-electron/docker-cli.ts",
      "orca-docker": "src/testing/orca-electron/docker-cli.ts",
    },
    format: ["esm"],
    platform: "node",
    sourcemap: true,
    clean: false,
  },
]);

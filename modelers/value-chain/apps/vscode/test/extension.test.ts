import { readFileSync } from "node:fs";
import { createRequire, isBuiltin } from "node:module";
import { dirname } from "node:path";
import { compileFunction } from "node:vm";
import type { BuildOptions } from "esbuild";
import { beforeEach, describe, expect, it, afterEach, vi } from "vitest";
import * as vscodeStub from "./__mocks__/vscode";
import { vscodeMock, Uri, window, workspace } from "./__mocks__/vscode";
import type * as vscode from "vscode";
import { DIAGRAM_VIEW_TYPE } from "../src/diagramEditorOptions.js";
import { valueChainNotation } from "@miragon/value-chain-schema-model/notation";
import { activate } from "../src/extension.js";
import { resetApplyEdit } from "./fakes";

describe("the production bundle", () => {
  interface Extension {
    activate(context: { extensionUri: unknown; subscriptions: { dispose(): unknown }[] }): void;
  }

  const manifest = JSON.parse(
    readFileSync(new URL("../package.json", import.meta.url), "utf8"),
  ) as {
    contributes: { customEditors: { viewType: string }[]; commands: { command: string }[] };
  };

  /** The extension host bundle exactly as `vscode:prepublish` builds it for the VSIX. */
  async function buildProductionHostBundle(): Promise<{ code: string; path: string }> {
    // A computed specifier: the config is untyped JavaScript, loaded by Node, not compiled by Vite.
    const configUrl = new URL("../esbuild.config.mjs", import.meta.url).href;
    const { bundleOptions } = (await import(/* @vite-ignore */ configUrl)) as {
      bundleOptions(mode: { production: boolean }): { host: BuildOptions };
    };
    const { host } = bundleOptions({ production: true });
    const esbuild = await import("esbuild");
    const result = await esbuild.build({ ...host, write: false, logLevel: "silent" });
    const [output] = result.outputFiles;
    if (!output) throw new Error("esbuild produced no extension host bundle");
    return { code: output.text, path: output.path };
  }

  /** Runs the bundle the way VS Code does: `vscode` from the host, Node's built-ins, nothing else. */
  function loadBundle({ code, path }: { code: string; path: string }): Extension {
    const nodeRequire = createRequire(path);
    const require = (id: string): unknown => {
      if (id === "vscode") return vscodeStub;
      if (isBuiltin(id)) return nodeRequire(id);
      throw new Error(`the bundle requires "${id}" at runtime, which the VSIX does not ship`);
    };
    const module = { exports: {} };
    compileFunction(code, ["exports", "require", "module", "__filename", "__dirname"], {
      filename: path,
    })(module.exports, require, module, path, dirname(path));
    return module.exports as Extension;
  }

  beforeEach(() => vscodeMock.reset());

  // The VSIX ships dist/extension.cjs without node_modules: a require esbuild leaves in the bundle
  // throws on activation, and VS Code then shows the diagram editor loading forever.
  describe("the production extension host bundle", () => {
    it("activates with only vscode and Node, registering the editor and every command", async () => {
      const extension = loadBundle(await buildProductionHostBundle());

      extension.activate({ extensionUri: vscodeStub.Uri.file("/ext"), subscriptions: [] });

      expect(vscodeMock.registeredEditors().map((editor) => editor.viewType)).toEqual(
        manifest.contributes.customEditors.map((editor) => editor.viewType),
      );
      expect(vscodeMock.registeredCommandIds().sort()).toEqual(
        manifest.contributes.commands.map((command) => command.command).sort(),
      );
    }, 60_000);
  });
});

describe("new diagrams", () => {
  const EMPTY_DOCUMENT = valueChainNotation.newModelText("New value chain");
  const EXAMPLE_DOCUMENT = valueChainNotation.exampleText;

  beforeEach(() => vscodeMock.reset());
  afterEach(() => {
    resetApplyEdit();
    vi.restoreAllMocks();
  });

  describe("New Empty Value Chain Diagram and New Value Chain Diagram from Example", () => {
    beforeEach(() => {
      activate({
        extensionUri: Uri.parse("file:/ext"),
        subscriptions: [],
      } as unknown as vscode.ExtensionContext);
      workspace.workspaceFolders = [{ uri: Uri.parse("file:/workspace") }];
    });

    function writes(writeFile: { mock: { calls: Array<[Uri, Uint8Array]> } }): unknown[][] {
      return writeFile.mock.calls.map(([uri, bytes]) => [uri.path, Buffer.from(bytes).toString()]);
    }

    function opened(): unknown[][] {
      return vscodeMock.executedCommands().filter(([command]) => command === "vscode.openWith");
    }

    it.each([
      ["valueChain.newDiagram", EMPTY_DOCUMENT],
      ["valueChain.newDiagramFromExample", EXAMPLE_DOCUMENT],
    ])(
      "%s saves a new diagram in the workspace folder and opens it in the diagram editor",
      async (command, text) => {
        const target = Uri.parse("file:/workspace/chain.vc.json");
        const showSaveDialog = vi.spyOn(window, "showSaveDialog").mockResolvedValue(target);
        const writeFile = vi.spyOn(workspace.fs, "writeFile");

        await vscodeMock.runCommand(command);

        expect(showSaveDialog).toHaveBeenCalledWith({
          title: "New Value Chain Diagram",
          saveLabel: "Create diagram",
          filters: { "Value Chain Diagram": ["vc.json", "vc"] },
          defaultUri: expect.objectContaining({ path: "/workspace/value-chain.vc.json" }),
        });
        expect(writes(writeFile)).toEqual([["/workspace/chain.vc.json", text]]);
        expect(opened()).toEqual([["vscode.openWith", target, DIAGRAM_VIEW_TYPE]]);
      },
    );

    it.each([
      ["/workspace/chain.json", "/workspace/chain.vc.json"],
      ["/workspace/chain", "/workspace/chain.vc.json"],
      ["/workspace/chain.vc", "/workspace/chain.vc"],
    ])("writes %s as %s, a name the diagram editor claims", async (chosen, path) => {
      vi.spyOn(window, "showSaveDialog").mockResolvedValue(Uri.parse(`file:${chosen}`));
      const writeFile = vi.spyOn(workspace.fs, "writeFile");

      await vscodeMock.runCommand("valueChain.newDiagram");

      expect(writes(writeFile)).toEqual([[path, EMPTY_DOCUMENT]]);
      expect(opened()).toEqual([
        ["vscode.openWith", expect.objectContaining({ path }), DIAGRAM_VIEW_TYPE],
      ]);
    });

    it("writes and opens nothing when the save dialog is dismissed", async () => {
      const writeFile = vi.spyOn(workspace.fs, "writeFile");

      await vscodeMock.runCommand("valueChain.newDiagramFromExample");

      expect(writeFile).not.toHaveBeenCalled();
      expect(opened()).toEqual([]);
    });

    it("asks before it replaces a diagram already at the corrected name, and keeps it unless told", async () => {
      vscodeMock.addFile(Uri.parse("file:/workspace/chain.vc.json"));
      vi.spyOn(window, "showSaveDialog").mockResolvedValue(Uri.parse("file:/workspace/chain.json"));
      const showWarningMessage = vi.spyOn(window, "showWarningMessage");
      const writeFile = vi.spyOn(workspace.fs, "writeFile");

      await vscodeMock.runCommand("valueChain.newDiagramFromExample");

      expect(showWarningMessage).toHaveBeenCalledWith(
        "chain.vc.json already exists. Do you want to replace it?",
        { modal: true },
        "Replace",
      );
      expect(writeFile).not.toHaveBeenCalled();
      expect(opened()).toEqual([]);
    });

    it("replaces the diagram at the corrected name once the question is answered with Replace", async () => {
      vscodeMock.addFile(Uri.parse("file:/workspace/chain.vc.json"));
      vi.spyOn(window, "showSaveDialog").mockResolvedValue(Uri.parse("file:/workspace/chain.json"));
      vi.spyOn(window, "showWarningMessage").mockResolvedValue("Replace");
      const writeFile = vi.spyOn(workspace.fs, "writeFile");

      await vscodeMock.runCommand("valueChain.newDiagramFromExample");

      expect(writes(writeFile)).toEqual([["/workspace/chain.vc.json", EXAMPLE_DOCUMENT]]);
      expect(opened()).toHaveLength(1);
    });

    it("does not ask about the file the save dialog itself confirmed", async () => {
      const target = Uri.parse("file:/workspace/chain.vc.json");
      vscodeMock.addFile(target);
      vi.spyOn(window, "showSaveDialog").mockResolvedValue(target);
      const showWarningMessage = vi.spyOn(window, "showWarningMessage");

      await vscodeMock.runCommand("valueChain.newDiagram");

      expect(showWarningMessage).not.toHaveBeenCalled();
      expect(opened()).toHaveLength(1);
    });
  });
});

// @vitest-environment node
import { readFileSync } from "node:fs";
import { beforeEach, describe, expect, it } from "vitest";
import { activate } from "../src/extension.js";
import * as vscodeMockModule from "./__mocks__/vscode.js";
import { vscodeMock } from "./__mocks__/vscode.js";
import { createRequire, isBuiltin } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, type BuildOptions } from "esbuild";

describe("the manifest's contributions", () => {
  interface Manifest {
    contributes: {
      commands: Array<{ command: string; title: string; shortTitle?: string; category: string }>;
      menus: Record<string, Array<{ command: string; when?: string; group?: string }>>;
      walkthroughs: Array<{ id: string; steps: Array<{ id: string; completionEvents: string[] }> }>;
      keybindings?: unknown;
    };
  }

  const manifestText = readFileSync(new URL("../package.json", import.meta.url), "utf8");
  const manifest = JSON.parse(manifestText) as Manifest;

  beforeEach(() => vscodeMock.reset());

  describe("the extension's contributions (guide §13.5)", () => {
    it("shows no em dash in a title or description of the manifest", () => {
      expect(manifestText).not.toContain("\u2014");
    });

    it("registers every contributed command on activation", () => {
      activate({ subscriptions: [], extensionUri: { path: "/extension" } } as never);
      expect(vscodeMock.registeredCommandIds().sort()).toEqual(
        manifest.contributes.commands.map((command) => command.command).sort(),
      );
    });

    it("offers Fit to View and the exports as commands of the category, in Title Case", () => {
      const titles = Object.fromEntries(
        manifest.contributes.commands.map((command) => [command.command, command.title]),
      );
      expect(titles).toMatchObject({
        "contextMaps.fitView": "Fit to View",
        "contextMaps.exportPng": "Export as PNG",
        "contextMaps.exportSvg": "Export as SVG",
        "contextMaps.exportJson": "Export as JSON",
        "contextMaps.exportCml": "Export as CML",
        "contextMaps.openSource": "Open Source to the Side",
        "contextMaps.openDiagram": "Open Diagram to the Side",
      });
      for (const command of manifest.contributes.commands) {
        expect(command.category).toBe("Context Maps");
      }
    });

    it("puts source and diagram side by side in the editor title's navigation", () => {
      const title = manifest.contributes.menus["editor/title"]!;
      expect(
        title.filter((entry) => entry.group === "navigation").map((entry) => entry.command),
      ).toEqual(["contextMaps.openSource", "contextMaps.openDiagram"]);
    });

    it("offers a new empty diagram, one from the example and one as PNG in the New File menu", () => {
      const shortTitles = new Map(
        manifest.contributes.commands.map((command) => [command.command, command.shortTitle]),
      );
      expect(
        manifest.contributes.menus["file/newFile"]!.map((entry) => [
          entry.command,
          entry.group,
          shortTitles.get(entry.command),
        ]),
      ).toEqual([
        ["contextMaps.newDiagram", "contextMaps@1", "Context Maps"],
        ["contextMaps.newFromExample", "contextMaps@2", "New Context Maps Diagram from Example"],
        ["contextMaps.newPngDiagram", "contextMaps@3", undefined],
      ]);
    });

    it("walks through New, Example and Source, and binds no keys of its own", () => {
      const walkthrough = manifest.contributes.walkthroughs[0]!;
      expect(walkthrough.id).toBe("getStarted");
      expect(walkthrough.steps.map((step) => step.id)).toEqual([
        "new",
        "example",
        "source",
        "learn",
      ]);
      expect(walkthrough.steps.slice(0, 3).map((step) => step.completionEvents)).toEqual([
        ["onCommand:contextMaps.newDiagram"],
        ["onCommand:contextMaps.newFromExample"],
        ["onCommand:contextMaps.openSource"],
      ]);
      expect(manifest.contributes.keybindings).toBeUndefined();
    });
  });
});

describe("the contributions of the shipped bundle", () => {
  interface Manifest {
    main: string;
    contributes: {
      customEditors: Array<{ viewType: string }>;
      commands: Array<{ command: string }>;
    };
  }

  interface Extension {
    activate(context: { extensionUri: unknown; subscriptions: unknown[] }): void;
  }

  const appDirectory = fileURLToPath(new URL("..", import.meta.url));
  const manifest = JSON.parse(readFileSync(join(appDirectory, "package.json"), "utf8")) as Manifest;
  const bundlePath = join(appDirectory, manifest.main);

  /** The host bundle `vscode:prepublish` builds into the VSIX, built in memory. */
  async function buildShippedHostBundle(): Promise<string> {
    // A computed specifier: the config is plain JS without types, and esbuild needs Node, not Vite.
    const configUrl = pathToFileURL(join(appDirectory, "esbuild.config.mjs")).href;
    const { hostOptions } = (await import(/* @vite-ignore */ configUrl)) as {
      hostOptions(production: boolean): BuildOptions;
    };
    const result = await build({ ...hostOptions(true), write: false, logLevel: "silent" });
    const output = result.outputFiles?.[0];
    if (!output) throw new Error("esbuild produced no host bundle");
    return output.text;
  }

  /**
   * Runs the bundle as VS Code runs it from the VSIX: `vscode` from the host, Node's built-ins,
   * nothing else.
   */
  function loadBundle(code: string, vscode: unknown): Extension {
    const nodeRequire = createRequire(bundlePath);
    const require = (id: string): unknown => {
      if (id === "vscode") return vscode;
      if (isBuiltin(id)) return nodeRequire(id);
      throw new Error(`the bundle requires "${id}" at runtime, which the VSIX doesn't ship`);
    };
    const module = { exports: {} };
    new Function("module", "exports", "require", "__filename", "__dirname", code)(
      module,
      module.exports,
      require,
      bundlePath,
      dirname(bundlePath),
    );
    return module.exports as Extension;
  }

  beforeEach(() => vscodeMockModule.vscodeMock.reset());

  // The VSIX ships the bundle without node_modules: a require esbuild left in it throws when VS Code
  // loads the extension, activate never runs and the custom editors never open.
  describe("the extension host bundle in the VSIX", () => {
    it("loads on its own and registers both diagram editors and every command", async () => {
      const registeredEditors: string[] = [];
      const vscode = {
        ...vscodeMockModule,
        window: {
          ...vscodeMockModule.window,
          registerCustomEditorProvider: (viewType: string) => {
            registeredEditors.push(viewType);
            return new vscodeMockModule.Disposable(() => undefined);
          },
        },
      };

      const extension = loadBundle(await buildShippedHostBundle(), vscode);
      extension.activate({
        extensionUri: vscodeMockModule.Uri.file("/extension"),
        subscriptions: [],
      });

      expect(registeredEditors).toEqual(
        manifest.contributes.customEditors.map((editor) => editor.viewType),
      );
      expect(vscodeMockModule.vscodeMock.registeredCommandIds().sort()).toEqual(
        manifest.contributes.commands.map((command) => command.command).sort(),
      );
    }, 60_000);
  });
});

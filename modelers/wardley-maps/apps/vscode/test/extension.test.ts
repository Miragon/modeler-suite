import type * as vscode from "vscode";
import { beforeEach, describe, it, expect, afterEach, vi } from "vitest";
import { readFileSync } from "node:fs";
import { parseDSL, patchDSL, serializeDSL } from "@miragon/wardley-dsl";
import { commands, vscodeMock, Uri, ViewColumn, window, workspace } from "./__mocks__/vscode";
import { MAP_VIEW_TYPE } from "../src/mapEditor.js";
import { EditorCommands, SHOW_DIAGRAM_COMMAND, SHOW_SOURCE_COMMAND } from "../src/commands.js";
import { WEBVIEW_COMMANDS } from "../src/protocol.js";
import { UPDATE_LINKS_SECTION } from "../src/linkUpdates.js";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import {
  asTextDocument,
  fakeDocument,
  fakeToken,
  fakeWebviewPanel,
  registerMapEditorForTest,
} from "./fakes.js";
import { revealFileLabel } from "@miragon/modeler-shell/vscode/extension";
import { activate } from "../src/extension.js";

describe("the contributions", () => {
  const EMPTY_MAP = wardleyNotation.newModelText("New map");
  const EXAMPLE_MAP = wardleyNotation.exampleText;

  const appRoot = new URL("../", import.meta.url);
  const read = (path: string) => readFileSync(new URL(path, appRoot), "utf8");

  interface Manifest {
    activationEvents: string[];
    contributes: {
      commands: Array<{ command: string; title: string; shortTitle?: string }>;
      grammars: Array<{ language: string; scopeName: string; path: string }>;
      menus: Record<string, Array<{ command: string; when?: string; group?: string }>>;
      walkthroughs: Array<{ id: string; steps: Array<{ id: string; completionEvents: string[] }> }>;
      configuration: {
        title: string;
        properties: Record<
          string,
          {
            type: string;
            enum: string[];
            enumDescriptions: string[];
            default: string;
            scope: string;
          }
        >;
      };
    };
  }
  const manifest = JSON.parse(read("package.json")) as Manifest;

  beforeEach(() => vscodeMock.reset());

  describe("commands", () => {
    async function openDiagram(path: string) {
      const { editors, provider } = registerMapEditorForTest();
      const panel = fakeWebviewPanel();
      const doc = fakeDocument(path, "title A\n");
      await provider.resolveCustomTextEditor(asTextDocument(doc), panel.panel, fakeToken);
      new EditorCommands(editors).register();
      return { provider, panel, doc };
    }

    it("contributes every registered command, and only shows them for maps", async () => {
      await openDiagram("/a.wmap");
      const contributed = manifest.contributes.commands.map((c) => c.command);
      const palette = new Map(
        manifest.contributes.menus.commandPalette!.map((m) => [m.command, m]),
      );

      for (const id of vscodeMock.registeredCommandIds()) {
        expect(contributed).toContain(id);
        expect(palette.get(id)?.when, id).toMatch(/wardley/);
      }
    });

    it("posts a diagram action to the focused diagram", async () => {
      const { panel } = await openDiagram("/a.wmap");

      await commands.executeCommand(WEBVIEW_COMMANDS.exportPng);

      expect(panel.posted).toContainEqual({ type: "command", name: "exportPng" });
    });

    it("tells the user when no diagram is focused", async () => {
      const { panel } = await openDiagram("/a.wmap");
      panel.setActive(false);

      await commands.executeCommand(WEBVIEW_COMMANDS.fitView);

      expect(panel.posted.some((m) => m.type === "command")).toBe(false);
      expect(vscodeMock.informationMessages()).toHaveLength(1);
    });

    it("opens the text beside the diagram, and the diagram beside the text", async () => {
      const { doc } = await openDiagram("/a.wmap");

      await commands.executeCommand(SHOW_SOURCE_COMMAND);
      window.activeTextEditor = { document: { uri: Uri.parse("file:/b.owm") } };
      await commands.executeCommand(SHOW_DIAGRAM_COMMAND);

      const openWith = vscodeMock.executedCommands().filter((c) => c.command === "vscode.openWith");
      expect(openWith.map((c) => [String(c.args[0]), c.args[1], c.args[2]])).toEqual([
        [doc.uri.toString(), "default", ViewColumn.Beside],
        ["file:/b.owm", MAP_VIEW_TYPE, ViewColumn.Beside],
      ]);
    });
  });

  describe("the editor title menu (guide §13.5)", () => {
    it("lists Fit, then the exports with PNG first", () => {
      const title = manifest.contributes.menus["editor/title"]!.filter(
        (entry) => (entry as { group?: string }).group !== "navigation",
      );
      expect(title.map((entry) => [entry.command, (entry as { group?: string }).group])).toEqual([
        ["wardley.fitView", "1_wardley@1"],
        ["wardley.exportPng", "2_wardley_export@1"],
        ["wardley.exportSvg", "2_wardley_export@2"],
        ["wardley.exportPngTransparent", "2_wardley_export@3"],
      ]);
    });

    it("titles the commands in Title Case as VS Code does", () => {
      const titles = Object.fromEntries(
        manifest.contributes.commands.map((c) => [c.command, c.title]),
      );
      expect(titles).toMatchObject({
        "wardley.fitView": "Fit to View",
        "wardley.exportPng": "Export as PNG",
        "wardley.exportSvg": "Export as SVG",
        "wardley.showSource": "Open Source to the Side",
      });
    });

    it("walks through new, example and source to the side, each completed by its command", () => {
      const walkthrough = manifest.contributes.walkthroughs[0]!;
      expect(walkthrough.id).toBe("getStarted");
      expect(walkthrough.steps.map((step) => step.id)).toEqual([
        "new",
        "example",
        "source",
        "learn",
      ]);
      expect(walkthrough.steps.slice(0, 3).map((step) => step.completionEvents)).toEqual([
        ["onCommand:wardley.newMap"],
        ["onCommand:wardley.newMapFromExample"],
        ["onCommand:wardley.showSource"],
      ]);
    });
  });

  describe("the New File menu (guide §13.5)", () => {
    it("offers a new empty map, then a new map from the example", () => {
      const shortTitles = new Map(
        manifest.contributes.commands.map((command) => [command.command, command.shortTitle]),
      );
      const entries = manifest.contributes.menus["file/newFile"]!;
      expect(
        entries.map((entry) => [entry.command, entry.group, shortTitles.get(entry.command)]),
      ).toEqual([
        ["wardley.newMap", "wardley@1", "Wardley Map"],
        ["wardley.newMapFromExample", "wardley@2", "New Wardley Map from Example"],
      ]);
    });
  });

  describe("updating map links on a move", () => {
    it("is a setting like markdown.updateLinksOnFileMove.enabled, asking by default", () => {
      const { title, properties } = manifest.contributes.configuration;
      expect(title).toBe("Wardley Maps");
      expect(Object.keys(properties)).toEqual([`${UPDATE_LINKS_SECTION}.enabled`]);
      expect(properties[`${UPDATE_LINKS_SECTION}.enabled`]).toMatchObject({
        type: "string",
        enum: ["prompt", "always", "never"],
        default: "prompt",
        scope: "resource",
      });
      expect(properties[`${UPDATE_LINKS_SECTION}.enabled`]!.enumDescriptions).toHaveLength(3);
    });

    it("is ready before any map was opened, for a workspace that holds maps", () => {
      expect(manifest.activationEvents).toEqual(
        expect.arrayContaining(["workspaceContains:**/*.wmap", "workspaceContains:**/*.owm"]),
      );
    });
  });

  describe("language support", () => {
    const grammar = JSON.parse(read("syntaxes/wardley.tmLanguage.json")) as {
      scopeName: string;
      repository: { keywords: { match: string } };
    };

    it("contributes the grammar and activates for the language", () => {
      expect(manifest.contributes.grammars).toContainEqual({
        language: "wardley-owm",
        scopeName: grammar.scopeName,
        path: "./syntaxes/wardley.tmLanguage.json",
      });
      expect(manifest.activationEvents).toContain("onLanguage:wardley-owm");
    });

    it("highlights every statement keyword the parser reads", () => {
      const source = (file: string) =>
        readFileSync(new URL(`../../../packages/dsl/src/${file}`, import.meta.url), "utf8");
      const tables = [
        ...source("config-statements.ts").matchAll(
          /\bread\(kw: string[\s\S]*?switch \(kw\) \{([\s\S]*?)default:/g,
        ),
        ...source("parser.ts").matchAll(
          /#readElementStatement\(kw: string[\s\S]*?switch \(kw\) \{([\s\S]*?)default:/g,
        ),
      ];
      expect(tables, "statement tables of the config and of the elements").toHaveLength(2);
      const parserKeywords = tables.flatMap((table) =>
        [...table[1]!.matchAll(/case (['"])([^'"]+)\1:/g)].map((m) => m[2]!),
      );
      const alternation = /\^\\s\*\(([^)]*)\)/.exec(grammar.repository.keywords.match)![1]!;
      const grammarKeywords = alternation.split("|");

      expect(parserKeywords.length).toBeGreaterThan(20);
      expect([...grammarKeywords].sort()).toEqual([...new Set(parserKeywords)].sort());
    });

    it("declares // and /* */ comments for Toggle Comment", () => {
      const config = JSON.parse(read("language-configuration.json")) as {
        comments: { lineComment: string; blockComment: [string, string] };
      };
      expect(config.comments).toEqual({ lineComment: "//", blockComment: ["/*", "*/"] });
    });
  });

  describe("templates", () => {
    it.each([
      ["example", EXAMPLE_MAP],
      ["empty", EMPTY_MAP],
    ])("the %s map is already in the modeler’s own format", (_name, text) => {
      const map = parseDSL(text);
      expect(serializeDSL(map)).toBe(text);
      expect(patchDSL(text, map)).toBe(text);
    });
  });

  describe("docs", () => {
    it("no longer promises that exported images reopen as maps", () => {
      for (const file of [
        "README.md",
        "media/walkthrough/new.md",
        "media/walkthrough/example.md",
        "media/walkthrough/learn.md",
      ]) {
        expect(read(file), file).not.toMatch(/embed/i);
      }
    });
  });
});

describe("the file commands", () => {
  const EMPTY_MAP = wardleyNotation.newModelText("New map");
  const EXAMPLE_MAP = wardleyNotation.exampleText;

  const PNG_BYTES = [0x89, 0x50, 0x4e, 0x47];
  const PNG_BASE64 = Buffer.from(PNG_BYTES).toString("base64");

  beforeEach(() => vscodeMock.reset());
  afterEach(() => vi.restoreAllMocks());

  async function openMap(uri: Uri) {
    const { provider } = registerMapEditorForTest();
    const document = fakeDocument(uri.path, "title Tea\n");
    document.uri = uri;
    const panel = fakeWebviewPanel();
    await provider.resolveCustomTextEditor(asTextDocument(document), panel.panel, fakeToken);
    return panel;
  }

  function written(): Array<[path: string, text: string]> {
    return vscodeMock
      .writtenFiles()
      .map(({ uri, content }) => [uri.path, new TextDecoder().decode(content)]);
  }

  describe("an export of the map editor, through the shell's save dialog", () => {
    it.each([
      ["png", "Export as PNG", "PNG image", "/maps/strategy.png"],
      ["svg", "Export as SVG", "SVG image", "/maps/strategy.svg"],
      [
        "png-transparent",
        "Export as PNG (4×, transparent)",
        "PNG image",
        "/maps/strategy-transparent@4x.png",
      ],
    ] as const)(
      "suggests the %s export beside the map, named as the web app names it",
      async (format, title, filter, path) => {
        const showSaveDialog = vi.spyOn(window, "showSaveDialog");
        const panel = await openMap(Uri.file("/maps/strategy.wmap"));

        await panel.receive({ type: "export", format, data: PNG_BASE64 });

        expect(showSaveDialog).toHaveBeenCalledWith({
          title,
          saveLabel: "Export",
          filters: { [filter]: [path.slice(path.lastIndexOf(".") + 1)] },
          defaultUri: expect.objectContaining({ path }),
        });
      },
    );

    it("suggests wardley-map in the first workspace folder for a map that is no file on disk", async () => {
      workspace.workspaceFolders = [{ uri: Uri.file("/workspace") }];
      const showSaveDialog = vi.spyOn(window, "showSaveDialog");
      const panel = await openMap(Uri.parse("untitled:Untitled-1"));

      await panel.receive({ type: "export", format: "png", data: PNG_BASE64 });

      expect(showSaveDialog.mock.calls[0]![0]).toMatchObject({
        defaultUri: { path: "/workspace/wardley-map.png" },
      });
    });

    it("writes the PNG's bytes and names the file with the action that reveals it", async () => {
      const target = Uri.file("/maps/strategy.png");
      vscodeMock.chooseSaveTarget(target);
      const reveal = revealFileLabel(process.platform);
      const showInformationMessage = vi
        .spyOn(window, "showInformationMessage")
        .mockResolvedValue(reveal as never);
      const panel = await openMap(Uri.file("/maps/strategy.wmap"));

      await panel.receive({ type: "export", format: "png", data: PNG_BASE64 });

      expect(vscodeMock.writtenFiles().map((file) => [...file.content])).toEqual([PNG_BYTES]);
      expect(showInformationMessage).toHaveBeenCalledWith("Exported strategy.png.", reveal);
      expect(vscodeMock.executedCommands()).toContainEqual({
        command: "revealFileInOS",
        args: [target],
      });
    });

    it("warns once the PNG is saved when its labels fell back to the system font", async () => {
      vscodeMock.chooseSaveTarget(Uri.file("/maps/strategy.png"));
      const panel = await openMap(Uri.file("/maps/strategy.wmap"));

      await panel.receive({ type: "export", format: "png", data: PNG_BASE64, fontFallback: true });

      expect(vscodeMock.writtenFiles()).toHaveLength(1);
      expect(vscodeMock.warningMessages()).toEqual([
        "Exported strategy.png in a system font. Geist couldn't be embedded.",
      ]);
      expect(vscodeMock.informationMessages()).toEqual([]);
    });
  });

  describe("New Empty Map and New Map from Example", () => {
    function activateExtension(): void {
      activate({
        extensionUri: Uri.file("/extension"),
        subscriptions: [],
      } as unknown as vscode.ExtensionContext);
    }

    it.each([
      ["wardley.newMap", EMPTY_MAP],
      ["wardley.newMapFromExample", EXAMPLE_MAP],
    ])(
      "%s saves a new map in the workspace folder and opens it in the map editor",
      async (command, text) => {
        activateExtension();
        workspace.workspaceFolders = [{ uri: Uri.file("/workspace") }];
        const target = Uri.file("/workspace/tea.wmap");
        vscodeMock.chooseSaveTarget(target);
        const showSaveDialog = vi.spyOn(window, "showSaveDialog");

        await commands.executeCommand(command);

        expect(showSaveDialog).toHaveBeenCalledWith({
          title: "New Wardley Map",
          saveLabel: "Create map",
          filters: { "Wardley Map": ["wmap", "owm"] },
          defaultUri: expect.objectContaining({ path: "/workspace/wardley-map.wmap" }),
        });
        expect(written()).toEqual([["/workspace/tea.wmap", text]]);
        expect(vscodeMock.executedCommands()).toContainEqual({
          command: "vscode.openWith",
          args: [target, MAP_VIEW_TYPE],
        });
      },
    );

    it("writes and opens nothing when the save dialog is dismissed", async () => {
      activateExtension();

      await commands.executeCommand("wardley.newMapFromExample");

      expect(written()).toEqual([]);
      expect(vscodeMock.executedCommands().map(({ command }) => command)).toEqual([
        "wardley.newMapFromExample",
      ]);
    });

    it("says which file it could not create, and opens nothing", async () => {
      activateExtension();
      vscodeMock.chooseSaveTarget(Uri.file("/read-only/tea.wmap"));
      vi.spyOn(workspace.fs, "writeFile").mockRejectedValue(new Error("EACCES"));
      vi.spyOn(console, "error").mockImplementation(() => undefined);
      const showErrorMessage = vi.spyOn(window, "showErrorMessage");

      await commands.executeCommand("wardley.newMap");

      expect(showErrorMessage).toHaveBeenCalledWith(
        "Couldn't create tea.wmap. Try again, or choose another folder.",
      );
      expect(vscodeMock.executedCommands().map(({ command }) => command)).toEqual([
        "wardley.newMap",
      ]);
    });
  });
});

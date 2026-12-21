// @vitest-environment node
/// <reference types="node" />
import { createRequire, isBuiltin } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as vscode from "vscode";

/**
 * The parts of `vscode` the extension's activation and its New commands use: the save dialog
 * answers `saveTarget`, a notification `answer`, and the files at `existing` paths are there before
 * a command runs.
 */
const host = vi.hoisted(() => {
  class Uri {
    constructor(
      readonly scheme: string,
      readonly path: string,
    ) {}
    static file(path: string): Uri {
      return new Uri("file", path);
    }
    static joinPath(base: Uri, ...segments: string[]): Uri {
      return new Uri(base.scheme, [base.path.replace(/\/$/, ""), ...segments].join("/"));
    }
    with(change: { path: string }): Uri {
      return new Uri(this.scheme, change.path);
    }
    toString(): string {
      return `${this.scheme}://${this.path}`;
    }
  }
  const disposable = { dispose: () => undefined };
  const state = {
    saveTarget: undefined as Uri | undefined,
    answer: undefined as string | undefined,
    existing: new Set<string>(),
    folders: undefined as { uri: Uri }[] | undefined,
  };
  const dialogs: unknown[] = [];
  const written: Array<{ path: string; bytes: Uint8Array }> = [];
  const notices: Array<{ level: string; text: string; modal?: boolean; actions: string[] }> = [];
  const executed: unknown[][] = [];
  const commands = new Map<string, () => unknown>();
  const notice =
    (level: string) =>
    (text: string, ...rest: Array<string | { modal?: boolean }>): Promise<string | undefined> => {
      const options = rest.find((item) => typeof item !== "string");
      notices.push({
        level,
        text,
        ...(options?.modal === undefined ? {} : { modal: options.modal }),
        actions: rest.filter((item): item is string => typeof item === "string"),
      });
      return Promise.resolve(level === "error" ? undefined : state.answer);
    };
  const vscodeStub = {
    Uri,
    EventEmitter: class {
      readonly event = () => disposable;
      fire(): void {}
      dispose(): void {}
    },
    languages: { createDiagnosticCollection: () => disposable },
    window: {
      registerCustomEditorProvider: () => disposable,
      showSaveDialog(options: unknown): Promise<Uri | undefined> {
        dialogs.push(options);
        return Promise.resolve(state.saveTarget);
      },
      showInformationMessage: notice("information"),
      showWarningMessage: notice("warning"),
      showErrorMessage: notice("error"),
    },
    workspace: {
      get workspaceFolders() {
        return state.folders;
      },
      fs: {
        writeFile(target: Uri, bytes: Uint8Array): Promise<void> {
          written.push({ path: target.path, bytes });
          state.existing.add(target.path);
          return Promise.resolve();
        },
        stat(target: Uri): Promise<unknown> {
          return state.existing.has(target.path)
            ? Promise.resolve({ type: 1 })
            : Promise.reject(new Error(`FileNotFound: ${target.path}`));
        },
      },
    },
    commands: {
      registerCommand(id: string, callback: () => unknown) {
        commands.set(id, callback);
        return disposable;
      },
      executeCommand(...args: unknown[]): Promise<undefined> {
        executed.push(args);
        return Promise.resolve(undefined);
      },
    },
  };
  return {
    Uri,
    vscodeStub,
    state,
    dialogs,
    written,
    notices,
    executed,
    run: (id: string) => commands.get(id)?.(),
    reset(): void {
      state.saveTarget = undefined;
      state.answer = undefined;
      state.existing.clear();
      state.folders = undefined;
      for (const list of [dialogs, written, notices, executed]) list.length = 0;
      commands.clear();
    },
  };
});

vi.mock("vscode", () => host.vscodeStub);

const { activate } = await import("./extension.js");
const { PNG_VIEW_TYPE } = await import("./commands.js");
const { DIAGRAM_VIEW_TYPE } = await import("./diagramEditorOptions.js");
const { teamTopologiesNotation } = await import("@miragon/team-topologies-schema-model/notation");
const EMPTY_MAP = teamTopologiesNotation.newModelText("New team topology");
const EXAMPLE_MAP = teamTopologiesNotation.exampleText;

function uri(path: string, scheme = "file"): vscode.Uri {
  return new host.Uri(scheme, path) as unknown as vscode.Uri;
}

function writtenText(): Array<[path: string, text: string]> {
  return host.written.map(({ path, bytes }) => [path, new TextDecoder().decode(bytes)]);
}

function opened(): unknown[][] {
  return host.executed.filter(([command]) => command === "vscode.openWith");
}

beforeEach(() => {
  host.reset();
});

describe("the New commands", () => {
  beforeEach(() => {
    activate({ extensionUri: uri("/extension"), subscriptions: [] } as never);
    host.state.folders = [{ uri: new host.Uri("file", "/workspace") }];
  });

  it.each([
    ["teamTopologies.newDiagram", EMPTY_MAP],
    ["teamTopologies.newFromExample", EXAMPLE_MAP],
  ])(
    "%s saves a new diagram in the workspace folder and opens it in the diagram editor",
    async (command, text) => {
      host.state.saveTarget = new host.Uri("file", "/workspace/shop.tt");

      await host.run(command);

      expect(host.dialogs).toEqual([
        {
          title: "New Team Topologies Diagram",
          saveLabel: "Create diagram",
          filters: { "Team Topologies": ["tt", "ttm.json"] },
          defaultUri: expect.objectContaining({ path: "/workspace/team-topology.tt" }) as unknown,
        },
      ]);
      expect(writtenText()).toEqual([["/workspace/shop.tt", text]]);
      expect(opened()).toEqual([["vscode.openWith", host.state.saveTarget, DIAGRAM_VIEW_TYPE]]);
    },
  );

  it("writes and opens nothing when the save dialog is dismissed", async () => {
    await host.run("teamTopologies.newFromExample");

    expect(host.written).toEqual([]);
    expect(opened()).toEqual([]);
  });

  it("saves an empty embedded PNG under a name the PNG editor claims and opens it there", async () => {
    host.state.saveTarget = new host.Uri("file", "/workspace/shop.png");

    await host.run("teamTopologies.newPngDiagram");

    expect(host.dialogs).toEqual([
      {
        title: "New Team Topologies Diagram (embedded PNG)",
        saveLabel: "Create diagram",
        filters: { "Team Topologies (PNG)": ["png"] },
        defaultUri: expect.objectContaining({ path: "/workspace/team-topology.tt.png" }) as unknown,
      },
    ]);
    expect(writtenText()).toEqual([["/workspace/shop.tt.png", ""]]);
    expect(opened()).toEqual([
      [
        "vscode.openWith",
        expect.objectContaining({ path: "/workspace/shop.tt.png" }),
        PNG_VIEW_TYPE,
      ],
    ]);
  });

  it("keeps a name the PNG editor already claims, without asking", async () => {
    host.state.saveTarget = new host.Uri("file", "/workspace/shop.ttm.png");
    host.state.existing.add("/workspace/shop.ttm.png");

    await host.run("teamTopologies.newPngDiagram");

    expect(host.notices).toEqual([]);
    expect(writtenText()).toEqual([["/workspace/shop.ttm.png", ""]]);
  });

  it("asks before it replaces a diagram already at the corrected name, and keeps it unless told", async () => {
    host.state.saveTarget = new host.Uri("file", "/workspace/shop.png");
    host.state.existing.add("/workspace/shop.tt.png");

    await host.run("teamTopologies.newPngDiagram");

    expect(host.notices).toEqual([
      {
        level: "warning",
        text: "shop.tt.png already exists. Do you want to replace it?",
        modal: true,
        actions: ["Replace"],
      },
    ]);
    expect(host.written).toEqual([]);
    expect(opened()).toEqual([]);
  });

  it("replaces the diagram at the corrected name once the question is answered with Replace", async () => {
    host.state.saveTarget = new host.Uri("file", "/workspace/shop.png");
    host.state.existing.add("/workspace/shop.tt.png");
    host.state.answer = "Replace";

    await host.run("teamTopologies.newPngDiagram");

    expect(writtenText()).toEqual([["/workspace/shop.tt.png", ""]]);
    expect(opened()).toHaveLength(1);
  });
});

// `fileURLToPath(import.meta.url)` instead of `new URL(file, import.meta.url)`, which Vite rewrites
// into an asset URL.
const here = dirname(fileURLToPath(import.meta.url));
const bundlePath = join(here, "../dist/extension.cjs");

interface Extension {
  activate(context: { extensionUri: unknown; subscriptions: unknown[] }): void;
}

async function buildHostBundle(): Promise<string> {
  // A computed specifier: the config is plain JS without types, and esbuild needs Node, not Vite.
  const configUrl = pathToFileURL(join(here, "../esbuild.config.mjs")).href;
  const { host } = await import(/* @vite-ignore */ configUrl);
  const esbuild = await import("esbuild");
  const result = await esbuild.build({
    ...host,
    write: false,
    sourcemap: false,
    logLevel: "silent",
  });
  const output = result.outputFiles?.[0];
  if (!output) throw new Error("esbuild produced no host bundle");
  return output.text;
}

/** Runs the bundle like VS Code does: `vscode` from the host, Node's built-ins, nothing else. */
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

// The VSIX ships dist/extension.cjs without node_modules: a require esbuild left in the bundle
// throws on activation, and VS Code then waits forever for the custom editors.
describe("the extension host bundle", () => {
  it("loads on its own and registers both diagram editors", async () => {
    const registeredEditors: string[] = [];
    const disposable = { dispose: () => undefined };
    const vscode = {
      EventEmitter: class {
        event = () => disposable;
      },
      languages: { createDiagnosticCollection: () => disposable },
      window: {
        registerCustomEditorProvider: (viewType: string) => {
          registeredEditors.push(viewType);
          return disposable;
        },
      },
      commands: { registerCommand: () => disposable },
    };

    const extension = loadBundle(await buildHostBundle(), vscode);
    extension.activate({ extensionUri: {}, subscriptions: [] });

    expect(registeredEditors).toEqual(["teamTopologies.editor", "teamTopologies.pngEditor"]);
  }, 60_000);
});

// @vitest-environment node
/// <reference types="node" />
import { beforeEach, describe, expect, it, vi } from "vitest";
import type * as vscode from "vscode";
import { revealFileLabel } from "@miragon/modeler-shell/vscode/extension";

/**
 * The parts of `vscode` an image export uses: the save dialog answers `saveTarget` and a
 * notification `answer`.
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
  const state = {
    saveTarget: undefined as Uri | undefined,
    answer: undefined as string | undefined,
    folders: undefined as { uri: Uri }[] | undefined,
  };
  const dialogs: unknown[] = [];
  const written: Array<{ path: string; bytes: Uint8Array }> = [];
  const notices: Array<{ level: string; text: string; actions: string[] }> = [];
  const executed: unknown[][] = [];
  const notice =
    (level: string) =>
    (text: string, ...actions: string[]): Promise<string | undefined> => {
      notices.push({ level, text, actions });
      return Promise.resolve(level === "error" ? undefined : state.answer);
    };
  const vscodeStub = {
    Uri,
    window: {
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
          return Promise.resolve();
        },
      },
    },
    commands: {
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
    reset(): void {
      state.saveTarget = undefined;
      state.answer = undefined;
      state.folders = undefined;
      for (const list of [dialogs, written, notices, executed]) list.length = 0;
    },
  };
});

vi.mock("vscode", () => host.vscodeStub);

const { ImageExport } = await import("./exportImage.js");

const PNG_BASE64 = Buffer.from("png bytes").toString("base64");

function uri(path: string, scheme = "file"): vscode.Uri {
  return new host.Uri(scheme, path) as unknown as vscode.Uri;
}

function writtenText(): Array<[path: string, text: string]> {
  return host.written.map(({ path, bytes }) => [path, new TextDecoder().decode(bytes)]);
}

beforeEach(() => {
  host.reset();
});

describe("an export of either editor, through the shell's save dialog", () => {
  it.each([
    ["png", "/work/shop.tt", "Export as PNG", { "PNG image": ["png"] }, "/work/shop.png"],
    ["svg", "/work/shop.ttm.json", "Export as SVG", { "SVG image": ["svg"] }, "/work/shop.svg"],
    ["svg", "/work/shop.tt.png", "Export as SVG", { "SVG image": ["svg"] }, "/work/shop.svg"],
    ["png", "/work/shop.ttm.png", "Export as PNG", { "PNG image": ["png"] }, "/work/shop.png"],
  ] as const)(
    "suggests the %s of %s beside it, without the double extension",
    async (format, source, title, filters, suggested) => {
      await new ImageExport(uri(source)).save({ type: "export", format, data: PNG_BASE64 });

      expect(host.dialogs).toEqual([
        {
          title,
          saveLabel: "Export",
          filters,
          defaultUri: expect.objectContaining({ path: suggested }) as unknown,
        },
      ]);
    },
  );

  it("suggests team-topology in the first workspace folder for a diagram that is no file", async () => {
    host.state.folders = [{ uri: new host.Uri("file", "/workspace") }];

    await new ImageExport(uri("Untitled-1", "untitled")).save({
      type: "export",
      format: "png",
      data: PNG_BASE64,
    });

    expect(host.dialogs[0]).toMatchObject({ defaultUri: { path: "/workspace/team-topology.png" } });
  });

  it("writes the PNG's bytes and names the file with the action that reveals it", async () => {
    host.state.saveTarget = new host.Uri("file", "/out/shop.png");
    const reveal = revealFileLabel(process.platform);
    host.state.answer = reveal;

    await new ImageExport(uri("/work/shop.tt")).save({
      type: "export",
      format: "png",
      data: PNG_BASE64,
    });

    expect(writtenText()).toEqual([["/out/shop.png", "png bytes"]]);
    expect(host.notices).toEqual([
      { level: "information", text: "Exported shop.png.", actions: [reveal] },
    ]);
    expect(host.executed).toEqual([["revealFileInOS", host.state.saveTarget]]);
  });

  it("warns once the PNG is saved when its labels came out in the system font", async () => {
    host.state.saveTarget = new host.Uri("file", "/out/shop.png");

    await new ImageExport(uri("/work/shop.tt")).save({
      type: "export",
      format: "png",
      data: PNG_BASE64,
      fontFallback: true,
    });

    expect(host.written).toHaveLength(1);
    expect(host.notices).toEqual([
      {
        level: "warning",
        text: "Exported shop.png in a system font. Geist couldn't be embedded.",
        actions: [revealFileLabel(process.platform)],
      },
    ]);
  });
});

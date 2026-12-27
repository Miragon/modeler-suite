import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revealFileLabel } from "@miragon/modeler-shell/vscode/extension";
import { MapExporter } from "../src/exportImage.js";
import { Uri, vscodeMock, window, workspace } from "./__mocks__/vscode.js";

beforeEach(() => vscodeMock.reset());
afterEach(() => vi.restoreAllMocks());

function written(): Array<[path: string, text: string]> {
  return workspace.fs.written.map(({ uri, content }) => [
    uri.path,
    new TextDecoder().decode(content),
  ]);
}

describe("an export of either editor, through the shell's save dialog", () => {
  it.each([
    ["png", "/maps/shop.cm", "Export as PNG", { "PNG image": ["png"] }, "/maps/shop.png"],
    ["svg", "/maps/shop.cm.png", "Export as SVG", { "SVG image": ["svg"] }, "/maps/shop.svg"],
    [
      "json",
      "/maps/shop.cm",
      "Export as JSON",
      { "Context map": ["cm.json", "json"] },
      "/maps/shop.cm.json",
    ],
    [
      "cml",
      "/maps/shop.cm.json",
      "Export as CML",
      { "Context Mapper CML": ["cml"] },
      "/maps/shop.cml",
    ],
  ] as const)(
    "suggests the %s of %s beside it, without the double extension",
    async (format, source, title, filters, suggested) => {
      const showSaveDialog = vi.spyOn(window, "showSaveDialog");

      await new MapExporter(Uri.file(source) as never).toFile({
        type: "export",
        format,
        data: "{}",
      });

      expect(showSaveDialog).toHaveBeenCalledWith({
        title,
        saveLabel: "Export",
        filters,
        defaultUri: expect.objectContaining({ path: suggested }),
      });
    },
  );

  it("suggests context-map in the first workspace folder for a map that is no file", async () => {
    workspace.workspaceFolders = [{ uri: Uri.file("/workspace") }];
    const showSaveDialog = vi.spyOn(window, "showSaveDialog");

    await new MapExporter(Uri.parse("untitled:Untitled-1") as never).toFile({
      type: "export",
      format: "cml",
      data: "ContextMap {}",
    });

    expect(showSaveDialog).toHaveBeenCalledWith(
      expect.objectContaining({
        defaultUri: expect.objectContaining({ path: "/workspace/context-map.cml" }),
      }),
    );
  });

  it("writes a PNG's bytes and names the file with the action that reveals it", async () => {
    const target = Uri.file("/maps/shop.png");
    vscodeMock.answerSaveDialog(target);
    const reveal = revealFileLabel(process.platform);
    vscodeMock.answerNotification(reveal);

    await new MapExporter(Uri.file("/maps/shop.cm") as never).toFile({
      type: "export",
      format: "png",
      data: "iVBORw0KGgo=",
    });

    expect([...workspace.fs.written[0]!.content.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(vscodeMock.notifications()).toEqual([
      { level: "info", message: "Exported shop.png.", items: [reveal] },
    ]);
    expect(vscodeMock.executedCommands()).toEqual([["revealFileInOS", target]]);
  });

  it("writes JSON and CML as their text", async () => {
    vscodeMock.answerSaveDialog(Uri.file("/maps/shop.cml"));

    await new MapExporter(Uri.file("/maps/shop.cm") as never).toFile({
      type: "export",
      format: "cml",
      data: 'ContextMap Shop { contains "Kasse" }',
    });

    expect(written()).toEqual([["/maps/shop.cml", 'ContextMap Shop { contains "Kasse" }']]);
  });
});

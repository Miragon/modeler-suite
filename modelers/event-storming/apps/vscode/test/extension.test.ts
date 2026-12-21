import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BOARD_VIEW_TYPE } from "../src/boardEditorOptions.js";
import { eventStormingNotation } from "@miragon/event-storming-dsl/notation";
import { Uri, vscodeMock, window, workspace } from "./__mocks__/vscode";
import { newProvider, resetApplyEdit } from "./fakes";
import { readFileSync } from "node:fs";
import { OPEN_BOARD_COMMAND, OPEN_SOURCE_COMMAND, WEBVIEW_COMMANDS } from "../src/commands.js";

const EMPTY_BOARD = eventStormingNotation.newModelText("New board");
const EXAMPLE_BOARD = eventStormingNotation.exampleText;

beforeEach(() => vscodeMock.reset());
afterEach(() => {
  resetApplyEdit();
  vi.restoreAllMocks();
});

describe("New Empty Board and New Board from Example", () => {
  function opened(): unknown[][] {
    return vscodeMock.executedCommands().filter(([command]) => command === "vscode.openWith");
  }

  it.each([
    ["eventStorming.newBoard", EMPTY_BOARD],
    ["eventStorming.newBoardFromExample", EXAMPLE_BOARD],
  ])(
    "%s saves a new board in the workspace folder and opens it in the board editor",
    async (command, text) => {
      newProvider();
      workspace.workspaceFolders = [{ uri: Uri.parse("file:/workspace") }];
      const board = Uri.parse("file:/workspace/checkout.storm");
      const showSaveDialog = vi.spyOn(window, "showSaveDialog").mockResolvedValue(board);
      const writeFile = vi.spyOn(workspace.fs, "writeFile");

      await vscodeMock.runCommand(command);

      expect(showSaveDialog).toHaveBeenCalledWith({
        title: "New Event Storming Board",
        saveLabel: "Create board",
        filters: { "Event Storming Board": ["storm"] },
        defaultUri: expect.objectContaining({ path: "/workspace/untitled.storm" }),
      });
      expect(
        writeFile.mock.calls.map(([uri, bytes]) => [uri, Buffer.from(bytes).toString()]),
      ).toEqual([[board, text]]);
      expect(opened()).toEqual([["vscode.openWith", board, BOARD_VIEW_TYPE]]);
    },
  );

  it("writes and opens nothing when the save dialog is dismissed", async () => {
    newProvider();
    const writeFile = vi.spyOn(workspace.fs, "writeFile");

    await vscodeMock.runCommand("eventStorming.newBoardFromExample");

    expect(writeFile).not.toHaveBeenCalled();
    expect(opened()).toEqual([]);
  });

  it("says which file it could not create, and opens nothing", async () => {
    newProvider();
    vi.spyOn(window, "showSaveDialog").mockResolvedValue(Uri.parse("file:/read-only/a.storm"));
    vi.spyOn(workspace.fs, "writeFile").mockRejectedValue(new Error("EACCES"));
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const showErrorMessage = vi.spyOn(window, "showErrorMessage");

    await vscodeMock.runCommand("eventStorming.newBoard");

    expect(showErrorMessage).toHaveBeenCalledWith(
      "Couldn't create a.storm. Try again, or choose another folder.",
    );
    expect(opened()).toEqual([]);
  });
});

interface CommandContribution {
  command: string;
  title: string;
  shortTitle?: string;
  category?: string;
  icon?: string;
}
interface MenuContribution {
  command: string;
  when?: string;
  group?: string;
}

const manifest = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  contributes: {
    commands: CommandContribution[];
    menus: Record<string, MenuContribution[]>;
    keybindings?: unknown;
    walkthroughs: Array<{ id: string; steps: Array<{ id: string; completionEvents: string[] }> }>;
  };
};
const { contributes } = manifest;
const ON_BOARD = "activeCustomEditorId == eventStorming.boardEditor";

describe("package.json contributions", () => {
  it("declares fit and export with Title Case titles in the Event Storming category", () => {
    const byId = new Map(contributes.commands.map((command) => [command.command, command]));

    expect(byId.get(WEBVIEW_COMMANDS.fitView)).toMatchObject({ title: "Fit to View" });
    expect(byId.get(WEBVIEW_COMMANDS.exportPng)).toMatchObject({ title: "Export as PNG" });
    expect(byId.get(WEBVIEW_COMMANDS.exportSvg)).toMatchObject({ title: "Export as SVG" });
    expect(byId.get(WEBVIEW_COMMANDS.exportPngTransparent)).toMatchObject({
      title: "Export as PNG (4×, Transparent)",
    });
    expect(byId.get(WEBVIEW_COMMANDS.exportJson)).toMatchObject({ title: "Export as JSON" });
    for (const id of Object.values(WEBVIEW_COMMANDS)) {
      expect(byId.get(id)?.category).toBe("Event Storming");
    }
  });

  it("puts them in the editor title overflow, fit first, only for a board", () => {
    const webviewCommands = new Set<string>(Object.values(WEBVIEW_COMMANDS));
    const entries = (contributes.menus["editor/title"] ?? []).filter((entry) =>
      webviewCommands.has(entry.command),
    );

    expect(entries.map((entry) => entry.command)).toEqual([
      WEBVIEW_COMMANDS.fitView,
      WEBVIEW_COMMANDS.exportPng,
      WEBVIEW_COMMANDS.exportSvg,
      WEBVIEW_COMMANDS.exportPngTransparent,
      WEBVIEW_COMMANDS.exportJson,
    ]);
    for (const entry of entries) {
      expect(entry.when).toBe(ON_BOARD);
      expect(entry.group).not.toMatch(/^navigation/);
    }
  });

  it("shows them in the Command Palette only while a board is focused", () => {
    const palette = new Map(
      (contributes.menus.commandPalette ?? []).map((entry) => [entry.command, entry.when]),
    );

    for (const id of Object.values(WEBVIEW_COMMANDS)) expect(palette.get(id)).toBe(ON_BOARD);
  });

  // Guide §13.5: source and board side by side from the title of either editor, with Codicons.
  it("offers the source beside a board and the board beside its source", () => {
    const byId = new Map(contributes.commands.map((command) => [command.command, command]));
    expect(byId.get(OPEN_SOURCE_COMMAND)).toMatchObject({
      title: "Open Source to the Side",
      category: "Event Storming",
      icon: "$(go-to-file)",
    });
    expect(byId.get(OPEN_BOARD_COMMAND)).toMatchObject({
      title: "Open Board to the Side",
      category: "Event Storming",
      icon: "$(open-preview)",
    });
    const title = new Map(
      (contributes.menus["editor/title"] ?? []).map((entry) => [entry.command, entry]),
    );
    expect(title.get(OPEN_SOURCE_COMMAND)).toEqual({
      command: OPEN_SOURCE_COMMAND,
      when: ON_BOARD,
      group: "navigation",
    });
    expect(title.get(OPEN_BOARD_COMMAND)).toEqual({
      command: OPEN_BOARD_COMMAND,
      when: "editorLangId == event-storming-dsl",
      group: "navigation",
    });
  });

  it("offers a new empty board, then a new board from the example, in the New File menu", () => {
    const shortTitles = new Map(
      contributes.commands.map((command) => [command.command, command.shortTitle]),
    );
    expect(
      (contributes.menus["file/newFile"] ?? []).map((entry) => [
        entry.command,
        entry.group,
        shortTitles.get(entry.command),
      ]),
    ).toEqual([
      ["eventStorming.newBoard", "eventStorming@1", "Event Storming Board"],
      [
        "eventStorming.newBoardFromExample",
        "eventStorming@2",
        "New Event Storming Board from Example",
      ],
    ]);
  });

  it("walks through new, example and source to the side, each completed by its command", () => {
    expect(contributes.walkthroughs[0]!.id).toBe("getStarted");
    const steps = contributes.walkthroughs[0]!.steps;
    expect(steps.map((step) => step.id).slice(0, 3)).toEqual(["new", "example", "source"]);
    expect(steps.slice(0, 3).map((step) => step.completionEvents)).toEqual([
      ["onCommand:eventStorming.newBoard"],
      ["onCommand:eventStorming.newBoardFromExample"],
      [`onCommand:${OPEN_SOURCE_COMMAND}`],
    ]);
  });

  it("contributes no keybindings: the canvas keys apply while the webview has focus", () => {
    expect(contributes.keybindings).toBeUndefined();
  });

  it("references only declared commands in menus", () => {
    const declared = new Set(contributes.commands.map((command) => command.command));

    for (const entries of Object.values(contributes.menus)) {
      for (const entry of entries) expect(declared.has(entry.command)).toBe(true);
    }
  });
});

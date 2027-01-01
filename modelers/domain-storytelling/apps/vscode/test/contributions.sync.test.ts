import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPEN_DIAGRAM_COMMAND, OPEN_SOURCE_COMMAND, WEBVIEW_COMMANDS } from "../src/commands.js";
import { DIAGRAM_VIEW_TYPE } from "../src/diagramEditorOptions.js";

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
    customEditors: Array<{
      viewType: string;
      selector: Array<{ filenamePattern: string }>;
      priority: string;
    }>;
    commands: CommandContribution[];
    menus: Record<string, MenuContribution[]>;
    keybindings?: unknown;
    walkthroughs: Array<{ id: string; steps: Array<{ id: string; completionEvents: string[] }> }>;
  };
};
const { contributes } = manifest;
const ON_DIAGRAM = "activeCustomEditorId == domainStorytelling.diagramEditor";

describe("package.json contributions", () => {
  // It replaces the extension Egon.io (miragon-gmbh.egon-vscode-extension), the default of *.egn.
  it("opens every .egn file by default", () => {
    expect(contributes.customEditors).toEqual([
      expect.objectContaining({
        viewType: DIAGRAM_VIEW_TYPE,
        selector: [{ filenamePattern: "*.egn" }],
        priority: "default",
      }),
    ]);
  });

  it("declares fit and export with Title Case titles in the Domain Storytelling category", () => {
    const byId = new Map(contributes.commands.map((command) => [command.command, command]));

    expect(byId.get(WEBVIEW_COMMANDS.fitView)).toMatchObject({ title: "Fit to View" });
    expect(byId.get(WEBVIEW_COMMANDS.exportPng)).toMatchObject({ title: "Export as PNG" });
    expect(byId.get(WEBVIEW_COMMANDS.exportSvg)).toMatchObject({ title: "Export as SVG" });
    for (const id of Object.values(WEBVIEW_COMMANDS)) {
      expect(byId.get(id)?.category).toBe("Domain Storytelling");
    }
  });

  it("puts them in the editor title overflow, fit first, only for a diagram", () => {
    const webviewCommands = new Set<string>(Object.values(WEBVIEW_COMMANDS));
    const entries = (contributes.menus["editor/title"] ?? []).filter((entry) =>
      webviewCommands.has(entry.command),
    );

    expect(entries.map((entry) => entry.command)).toEqual([
      WEBVIEW_COMMANDS.fitView,
      WEBVIEW_COMMANDS.exportPng,
      WEBVIEW_COMMANDS.exportSvg,
    ]);
    for (const entry of entries) {
      expect(entry.when).toBe(ON_DIAGRAM);
      expect(entry.group).not.toMatch(/^navigation/);
    }
  });

  it("shows them in the Command Palette only while a diagram is focused", () => {
    const palette = new Map(
      (contributes.menus.commandPalette ?? []).map((entry) => [entry.command, entry.when]),
    );

    for (const id of Object.values(WEBVIEW_COMMANDS)) expect(palette.get(id)).toBe(ON_DIAGRAM);
  });

  // Guide §13.5: source and diagram side by side from the title of either editor, with Codicons.
  it("offers the source beside a diagram and the diagram beside its source", () => {
    const byId = new Map(contributes.commands.map((command) => [command.command, command]));
    expect(byId.get(OPEN_SOURCE_COMMAND)).toMatchObject({
      title: "Open Source to the Side",
      category: "Domain Storytelling",
      icon: "$(go-to-file)",
    });
    expect(byId.get(OPEN_DIAGRAM_COMMAND)).toMatchObject({
      title: "Open Diagram to the Side",
      category: "Domain Storytelling",
      icon: "$(open-preview)",
    });
    const title = new Map(
      (contributes.menus["editor/title"] ?? []).map((entry) => [entry.command, entry]),
    );
    expect(title.get(OPEN_SOURCE_COMMAND)).toEqual({
      command: OPEN_SOURCE_COMMAND,
      when: ON_DIAGRAM,
      group: "navigation",
    });
    expect(title.get(OPEN_DIAGRAM_COMMAND)).toEqual({
      command: OPEN_DIAGRAM_COMMAND,
      when: "editorLangId == domain-story",
      group: "navigation",
    });
  });

  it("offers a new empty story, then a new story from the example, in the New File menu", () => {
    const byId = new Map(contributes.commands.map((command) => [command.command, command]));
    expect(
      (contributes.menus["file/newFile"] ?? []).map((entry) => {
        const command = byId.get(entry.command);
        return [entry.command, entry.group, command?.shortTitle ?? command?.title];
      }),
    ).toEqual([
      ["domainStorytelling.newDiagram", "domainStorytelling@1", "Domain Story"],
      [
        "domainStorytelling.newDiagramFromExample",
        "domainStorytelling@2",
        "New Domain Story from Example",
      ],
    ]);
  });

  it("walks through new, example and source to the side, each completed by its command", () => {
    expect(contributes.walkthroughs[0]!.id).toBe("getStarted");
    const steps = contributes.walkthroughs[0]!.steps;
    expect(steps.map((step) => step.id).slice(0, 3)).toEqual(["new", "example", "source"]);
    expect(steps.slice(0, 3).map((step) => step.completionEvents)).toEqual([
      ["onCommand:domainStorytelling.newDiagram"],
      ["onCommand:domainStorytelling.newDiagramFromExample"],
      [`onCommand:${OPEN_SOURCE_COMMAND}`],
    ]);
  });

  it("contributes no keybindings: the canvas keys apply while the webview has focus", () => {
    expect(contributes.keybindings).toBeUndefined();
  });

  it("ships THIRD_PARTY_NOTICES.md in the VSIX", () => {
    const ignored = readFileSync(new URL("../.vscodeignore", import.meta.url), "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith("#"));
    expect(ignored.some((pattern) => /THIRD_PARTY|\*\.md|^\*\*$/.test(pattern))).toBe(false);
  });

  it("references only declared commands in menus", () => {
    const declared = new Set(contributes.commands.map((command) => command.command));

    for (const entries of Object.values(contributes.menus)) {
      for (const entry of entries) expect(declared.has(entry.command)).toBe(true);
    }
  });
});

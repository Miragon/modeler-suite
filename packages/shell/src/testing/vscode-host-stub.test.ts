import { describe, expect, it, vi } from "vitest";

import { DESIGN_IQ_EXTENSION_ID } from "../vscode/extension/index.js";
import { createVsCodeHostStub } from "./vscode-host-stub.js";

describe("createVsCodeHostStub: text documents", () => {
  it("keeps the line break the text uses first, and reports lines as VS Code does", () => {
    const host = createVsCodeHostStub();
    const crlf = host.openTextDocument("/a.wmap", "title A\r\nnote\n");
    expect(crlf.eol).toBe("\r\n");
    expect(crlf.getText()).toBe("title A\r\nnote\r\n");
    expect(crlf.lineCount).toBe(3);
    expect(crlf.lineAt(1).text).toBe("note");
    expect(() => crlf.lineAt(3)).toThrow(/Illegal value/);
    expect(host.openTextDocument("/b.wmap", "", { eol: "\r\n" }).eol).toBe("\r\n");
  });

  it("applies a workspace edit in the document's line break and fires one change", () => {
    const host = createVsCodeHostStub();
    const document = host.openTextDocument("/a.wmap", "a\r\nb\r\nc\r\n");
    const changes = vi.fn();
    host.vscode.workspace.onDidChangeTextDocument(changes);
    const edit = new host.vscode.WorkspaceEdit();
    edit.replace(document.uri, new host.vscode.Range(1, 0, 2, 0), "B\nB2\n");

    return host.vscode.workspace.applyEdit(edit).then((applied) => {
      expect(applied).toBe(true);
      expect(document.getText()).toBe("a\r\nB\r\nB2\r\nc\r\n");
      expect(changes).toHaveBeenCalledTimes(1);
      expect(changes.mock.calls[0]?.[0]).toMatchObject({ document });
      expect(host.appliedEdits).toHaveLength(1);
    });
  });

  it("logs what a change listener throws and still applies the edit, as VS Code does", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    const host = createVsCodeHostStub();
    const document = host.openTextDocument("/a.wmap", "a\n");
    const failure = new Error("listener failed");
    const later = vi.fn();
    host.vscode.workspace.onDidChangeTextDocument(() => {
      throw failure;
    });
    host.vscode.workspace.onDidChangeTextDocument(later);
    const edit = new host.vscode.WorkspaceEdit();
    edit.replace(document.uri, new host.vscode.Range(0, 0, 0, 1), "b");

    expect(await host.vscode.workspace.applyEdit(edit)).toBe(true);
    expect(() => host.replaceText(document, "c\n")).not.toThrow();
    expect(document.getText()).toBe("c\n");
    expect(later).toHaveBeenCalledTimes(2);
    expect(host.listenerErrors).toEqual([failure, failure]);
    expect(logged).toHaveBeenCalledTimes(2);
    logged.mockRestore();
  });

  it("refuses an edit to a read-only document and one built without its WorkspaceEdit", async () => {
    const host = createVsCodeHostStub();
    const document = host.openTextDocument("/a.wmap", "a\n");
    document.readOnly = true;
    const edit = new host.vscode.WorkspaceEdit();
    edit.replace(document.uri, new host.vscode.Range(0, 0, 0, 1), "b");
    expect(await host.vscode.workspace.applyEdit(edit)).toBe(false);
    await expect(host.vscode.workspace.applyEdit({ replace: () => undefined })).rejects.toThrow(
      /WorkspaceEdit/,
    );
    expect(document.getText()).toBe("a\n");
  });

  it("undoes and redoes edits and outside changes one by one, and saves without a content change", () => {
    const host = createVsCodeHostStub();
    const document = host.openTextDocument("/a.wmap", "a\n");
    const changes: unknown[][] = [];
    host.vscode.workspace.onDidChangeTextDocument((event) =>
      changes.push([...event.contentChanges]),
    );
    host.replaceText(document, "b\n");
    host.replaceText(document, "c\n");

    expect(host.undo(document)).toBe(true);
    expect(document.getText()).toBe("b\n");
    expect(host.redo(document)).toBe(true);
    expect(document.getText()).toBe("c\n");
    expect(host.undo(document)).toBe(true);
    expect(host.undo(document)).toBe(true);
    expect(host.undo(document)).toBe(false);
    expect(document.getText()).toBe("a\n");

    host.save(document);
    expect(changes.at(-1)).toEqual([]);
    expect(changes.slice(0, -1).every((contentChanges) => contentChanges.length === 1)).toBe(true);
  });

  it("holds edits until released, as VS Code applies them later", async () => {
    const host = createVsCodeHostStub();
    const document = host.openTextDocument("/a.wmap", "a\n");
    const release = host.holdEdits();
    const edit = new host.vscode.WorkspaceEdit();
    edit.replace(document.uri, new host.vscode.Range(0, 0, 0, 1), "b");
    const applied = host.vscode.workspace.applyEdit(edit);
    expect(document.getText()).toBe("a\n");
    release();
    expect(await applied).toBe(true);
    expect(document.getText()).toBe("b\n");
  });
});

describe("createVsCodeHostStub: custom editors", () => {
  it("opens a document in the editor registered for the view type, until it is disposed", async () => {
    const host = createVsCodeHostStub();
    const document = host.openTextDocument("/a.wmap", "a\n");
    const resolveCustomTextEditor = vi.fn();
    const registration = host.vscode.window.registerCustomEditorProvider("modeler.editor", {
      resolveCustomTextEditor,
    });

    const panel = await host.openCustomEditor("modeler.editor", document, { active: false });
    expect(resolveCustomTextEditor).toHaveBeenCalledWith(document, panel, {});
    expect(panel.active).toBe(false);

    registration.dispose();
    await expect(host.openCustomEditor("modeler.editor", document)).rejects.toThrow(
      /No custom editor/,
    );
  });

  it("delivers the panel's messages both ways, and none after it closed", async () => {
    const host = createVsCodeHostStub();
    const delivered: unknown[] = [];
    const received: unknown[] = [];
    host.vscode.window.registerCustomEditorProvider("modeler.editor", {
      resolveCustomTextEditor: (_document, panel) => {
        panel.webview.onDidReceiveMessage((message) => received.push(message));
      },
    });
    const panel = await host.openCustomEditor(
      "modeler.editor",
      host.openTextDocument("/a.wmap", "a\n"),
      { deliver: (message) => delivered.push(message) },
    );

    await panel.receive({ type: "ready" });
    expect(await panel.webview.postMessage({ type: "init" })).toBe(true);
    panel.dispose();
    expect(await panel.webview.postMessage({ type: "update" })).toBe(false);

    expect(received).toEqual([{ type: "ready" }]);
    expect(delivered).toEqual([{ type: "init" }]);
    expect(panel.posted).toEqual([{ type: "init" }]);
  });

  it("records commands and notifications and switches the color theme", async () => {
    const host = createVsCodeHostStub();
    const themes = vi.fn();
    host.vscode.window.onDidChangeActiveColorTheme(themes);
    await host.vscode.commands.executeCommand("revealFileInOS", "/a.png");
    await host.vscode.window.showInformationMessage("Exported a.png.");
    await host.vscode.window.showErrorMessage("Couldn't export a.png.");
    host.setColorThemeKind(2);

    expect(host.executedCommands).toEqual([{ command: "revealFileInOS", args: ["/a.png"] }]);
    expect(host.notifications).toEqual([
      { severity: "info", message: "Exported a.png." },
      { severity: "error", message: "Couldn't export a.png." },
    ]);
    expect(host.vscode.window.activeColorTheme.kind).toBe(2);
    expect(themes).toHaveBeenCalledWith({ kind: 2 });
  });
});

describe("createVsCodeHostStub: designIQ", () => {
  it("installs designIQ, inactive, under its extension id", async () => {
    const host = createVsCodeHostStub();
    const extension = host.vscode.extensions?.getExtension(DESIGN_IQ_EXTENSION_ID);
    expect(extension).toBe(host.designIq?.extension);
    expect(extension?.isActive).toBe(false);
    expect(host.vscode.extensions?.getExtension("miragon-gmbh.other")).toBeUndefined();
    await extension?.activate();
    expect(host.designIq?.activations).toBe(1);
  });

  it("passes its options to designIQ, or leaves designIQ out", () => {
    expect(createVsCodeHostStub({ designIq: { active: true } }).designIq?.extension.isActive).toBe(
      true,
    );
    const without = createVsCodeHostStub({ designIq: false });
    expect(without.designIq).toBeUndefined();
    expect(without.vscode.extensions?.getExtension(DESIGN_IQ_EXTENSION_ID)).toBeUndefined();
  });

  it("opens a document under another scheme, by which designIQ finds its room", async () => {
    const host = createVsCodeHostStub({ designIq: { active: true } });
    const live = host.openTextDocument("/maps/a.wmap", "a\n", { scheme: "designiq" });
    const local = host.openTextDocument("/maps/a.wmap", "b\n");
    expect(live.uri.scheme).toBe("designiq");
    expect(String(live.uri)).toBe("designiq:///maps/a.wmap");
    expect(String(local.uri)).toBe("file:///maps/a.wmap");
    expect(live.getText()).toBe("a\n");
    expect(local.getText()).toBe("b\n");
    const exported = host.designIq?.extension.exports;
    expect(exported?.v1?.presence(live.uri)).toBeDefined();
    expect(exported?.v1?.presence(local.uri)).toBeUndefined();
  });

  it("fires a view state change for focus and for visibility alike", async () => {
    const host = createVsCodeHostStub();
    host.vscode.window.registerCustomEditorProvider("modeler.editor", {
      resolveCustomTextEditor: () => undefined,
    });
    const panel = await host.openCustomEditor(
      "modeler.editor",
      host.openTextDocument("/a.wmap", "a\n"),
    );
    const states: Array<{ visible: boolean; active: boolean }> = [];
    panel.onDidChangeViewState(() => states.push({ visible: panel.visible, active: panel.active }));
    panel.setActive(false);
    panel.setVisible(false);
    panel.setVisible(true);
    expect(states).toEqual([
      { visible: true, active: false },
      { visible: false, active: false },
      { visible: true, active: false },
    ]);
  });
});

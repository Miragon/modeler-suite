import { afterEach, beforeEach, describe, it, expect, vi } from "vitest";
import {
  type WorkspaceEdit,
  workspace,
  vscodeMock,
  Uri,
  window,
  ColorThemeKind,
} from "./__mocks__/vscode";
import {
  applyRangeEdit,
  fakeDocument,
  installEchoingApplyEdit,
  openBoard,
  resetApplyEdit,
} from "./fakes";
import { revealFileLabel } from "@miragon/modeler-shell/vscode/extension";

/**
 * Characterization of the text-editor host's echo protection: graphical edits the webview produces
 * come back as `onDidChangeTextDocument` and MUST be swallowed (not re-imported), while genuinely
 * external edits MUST reach the webview exactly once. Verified black-box via posted messages, since
 * the pending echoes are private to the shell's document plumbing.
 */

beforeEach(() => vscodeMock.reset());
afterEach(() => {
  resetApplyEdit();
  vi.restoreAllMocks();
});

describe("the board editor: echo protection", () => {
  it("posts init with the document text on `ready`", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    const h = await openBoard(doc);

    await h.receive({ type: "ready" });

    expect(h.posted).toContainEqual({ type: "init", text: "title A\n" });
  });

  it("swallows the echo of the webview‑s own edit (no `update` posted back)", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    installEchoingApplyEdit(doc);
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title B\n" });

    expect(doc.getText()).toBe("title B\n");
    expect(h.updates()).toEqual([]);
  });

  it("suppresses BOTH echoes for two edits in quick succession", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    installEchoingApplyEdit(doc);
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title B\n" });
    await h.receive({ type: "edit", text: "title C\n" });

    expect(doc.getText()).toBe("title C\n");
    expect(h.updates()).toEqual([]);
  });

  it("suppresses the echoes of edits sent without waiting for each other", async () => {
    const doc = fakeDocument("/a.storm", "title A\n\nevent One [0, 0]\n");
    installEchoingApplyEdit(doc);
    const h = await openBoard(doc);

    await Promise.all([
      h.receive({ type: "edit", text: "title A\n\nevent One [0, 0]\nevent Two [100, 0]\n" }),
      h.receive({ type: "edit", text: "title B\n\nevent One [0, 0]\nevent Two [100, 0]\n" }),
    ]);

    expect(doc.getText()).toBe("title B\n\nevent One [0, 0]\nevent Two [100, 0]\n");
    expect(h.updates()).toEqual([]);
  });

  it("recognizes the echo when the document uses CRLF line breaks", async () => {
    const doc = fakeDocument("/a.storm", "title A\r\nevent One [0, 0]\r\n");
    installEchoingApplyEdit(doc);
    workspace.applyEdit = ((original) => (edit: WorkspaceEdit) => {
      for (const change of edit.edits) change.text = change.text.replace(/\n/g, "\r\n");
      return original(edit);
    })(workspace.applyEdit);
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title B\nevent One [0, 0]\n" });

    expect(doc.getText()).toBe("title B\r\nevent One [0, 0]\r\n");
    expect(h.updates()).toEqual([]);
  });

  it("forwards a genuinely external change as exactly one `update`", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    const h = await openBoard(doc);

    doc.set("title EXTERNAL\n");
    vscodeMock.fireDidChangeTextDocument(doc);

    expect(h.updates()).toEqual(["title EXTERNAL\n"]);
  });

  it("does not applyEdit for a no-op edit (text equals current document)", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    const applyEdit = vi.fn((_edit: WorkspaceEdit) => Promise.resolve(true));
    workspace.applyEdit = applyEdit;
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title A\n" });

    expect(applyEdit).not.toHaveBeenCalled();
  });

  it("does NOT suppress when applyEdit fails (write rejected -> echo still forwarded)", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    workspace.applyEdit = (_edit: WorkspaceEdit) => Promise.resolve(false); // e.g. read-only file
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title B\n" });
    // The canvas shows B but the document kept A: the webview is shown the document again.
    expect(h.updates()).toEqual(["title A\n"]);
    // The write failed, so the entry was removed; a later change carrying that text is NOT an echo.
    doc.set("title B\n");
    vscodeMock.fireDidChangeTextDocument(doc);

    expect(h.updates()).toEqual(["title A\n", "title B\n"]);
  });

  it("shows the document again when applyEdit rejects, and keeps writing later edits", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    const applied = installEchoingApplyEdit(doc);
    let reject = true;
    workspace.applyEdit = ((original) => (edit: WorkspaceEdit) =>
      reject ? Promise.reject(new Error("the document changed meanwhile")) : original(edit))(
      workspace.applyEdit,
    );
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title B\n" });
    reject = false;
    await h.receive({ type: "edit", text: "title C\n" });

    expect(doc.getText()).toBe("title C\n");
    expect(applied).toHaveLength(1);
    expect(h.updates()).toEqual(["title A\n"]);
  });

  it("leaves a refused edit to the newer edit queued behind it", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    installEchoingApplyEdit(doc);
    let refuse = true;
    workspace.applyEdit = ((original) => (edit: WorkspaceEdit) => {
      if (!refuse) return original(edit);
      refuse = false;
      return Promise.resolve(false);
    })(workspace.applyEdit);
    const h = await openBoard(doc);

    await Promise.all([
      h.receive({ type: "edit", text: "title B\n" }),
      h.receive({ type: "edit", text: "title C\n" }),
    ]);

    expect(doc.getText()).toBe("title C\n");
    expect(h.updates()).toEqual([]);
  });

  it("posts nothing for a change event without content changes (save, dirty state)", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    const h = await openBoard(doc);

    vscodeMock.fireDidChangeTextDocument(doc, []);

    expect(h.updates()).toEqual([]);
  });

  it("ignores changes of other documents", async () => {
    const doc = fakeDocument("/a.storm", "title A\n");
    const other = fakeDocument("/b.storm", "title B\n");
    const h = await openBoard(doc);

    vscodeMock.fireDidChangeTextDocument(other);

    expect(h.updates()).toEqual([]);
  });
});

describe("the board editor: minimal edits", () => {
  it("writes ONE WorkspaceEdit per canvas change, touching only the changed lines", async () => {
    const doc = fakeDocument("/a.storm", "title A\n\nevent One [0, 0]\nevent Two [100, 0]\n");
    const applied = installEchoingApplyEdit(doc);
    const h = await openBoard(doc);

    await h.receive({ type: "edit", text: "title A\n\nevent One [40, 0]\nevent Two [100, 0]\n" });

    expect(applied).toHaveLength(1);
    expect(applied[0]!.edits).toHaveLength(1);
    expect(applied[0]!.edits[0]).toMatchObject({
      range: { start: { line: 2, character: 0 }, end: { line: 3, character: 0 } },
      text: "event One [40, 0]\n",
    });
  });

  it("diffs each edit against the document the previous edit left, though VS Code applies it later", async () => {
    const doc = fakeDocument("/a.storm", "title A\nevent One [0, 0]\n");
    const pendingWrites: Array<() => void> = [];
    workspace.applyEdit = (edit: WorkspaceEdit) =>
      new Promise<boolean>((resolve) => {
        pendingWrites.push(() => {
          for (const change of edit.edits)
            doc.set(applyRangeEdit(doc.getText(), change.range, change.text));
          vscodeMock.fireDidChangeTextDocument(doc);
          resolve(true);
        });
      });
    const h = await openBoard(doc);

    const added = "title A\nevent Two [100, 0]\nevent One [0, 0]\n";
    const moved = "title A\nevent Two [100, 0]\nevent One [40, 0]\n";
    const nudged = "title A\nevent Two [100, 0]\nevent One [80, 0]\n";
    let settled = false;
    void Promise.all([
      h.receive({ type: "edit", text: added }),
      h.receive({ type: "edit", text: moved }),
      h.receive({ type: "edit", text: nudged }),
    ]).then(() => (settled = true));
    while (!settled) {
      await new Promise((resolve) => setTimeout(resolve, 0));
      pendingWrites.shift()?.();
    }

    expect(doc.getText()).toBe(nudged);
    expect(h.updates()).toEqual([]);
  });
});

const target = Uri.parse("file:/boards/checkout.png");
const PNG_BASE64 = Buffer.from("png!").toString("base64");

describe("an export of the board editor, through the shell's save dialog", () => {
  it.each([
    ["png", "/boards/checkout.png", "PNG image", "Export as PNG"],
    ["svg", "/boards/checkout.svg", "SVG image", "Export as SVG"],
    [
      "png-transparent",
      "/boards/checkout-transparent@4x.png",
      "PNG image",
      "Export as PNG (4×, transparent)",
    ],
    ["json", "/boards/checkout.json", "JSON board", "Export as JSON"],
  ] as const)(
    "suggests the %s export beside the board, named as the web app names it",
    async (format, path, filter, title) => {
      const showSaveDialog = vi
        .spyOn(window, "showSaveDialog")
        .mockResolvedValue(Uri.parse(`file:${path}`));
      const writeFile = vi.spyOn(workspace.fs, "writeFile");
      const h = await openBoard(fakeDocument("/boards/checkout.storm", "title A\n"));
      const data = { json: '{"config":{}}', svg: "<svg/>" }[format as string] ?? PNG_BASE64;

      await h.receive({ type: "export", format, data });

      expect(showSaveDialog).toHaveBeenCalledWith({
        title,
        saveLabel: "Export",
        filters: { [filter]: [path.slice(path.lastIndexOf(".") + 1)] },
        defaultUri: expect.objectContaining({ path }),
      });
      expect(Buffer.from(writeFile.mock.calls[0]![1]).toString()).toBe(
        data === PNG_BASE64 ? "png!" : data,
      );
    },
  );

  it("suggests event-storming-board in the first workspace folder for a board that is no file", async () => {
    workspace.workspaceFolders = [{ uri: Uri.parse("file:/workspace") }];
    const showSaveDialog = vi.spyOn(window, "showSaveDialog");
    const board = fakeDocument("/Untitled-1", "title A\n");
    board.uri = Uri.parse("untitled:Untitled-1");
    const h = await openBoard(board);

    await h.receive({ type: "export", format: "json", data: "{}" });

    expect(showSaveDialog.mock.calls[0]![0]).toMatchObject({
      defaultUri: { path: "/workspace/event-storming-board.json" },
    });
  });

  it("names the file with the action that reveals it", async () => {
    vi.spyOn(window, "showSaveDialog").mockResolvedValue(target);
    const reveal = revealFileLabel(process.platform);
    const showInformationMessage = vi
      .spyOn(window, "showInformationMessage")
      .mockResolvedValue(reveal);
    const h = await openBoard(fakeDocument("/boards/checkout.storm", "title A\n"));

    await h.receive({ type: "export", format: "png", data: PNG_BASE64 });

    expect(showInformationMessage).toHaveBeenCalledWith("Exported checkout.png.", reveal);
    expect(vscodeMock.executedCommands()).toContainEqual(["revealFileInOS", target]);
  });

  it("saves a PNG in the system font and warns about it, with the same reveal action", async () => {
    vi.spyOn(window, "showSaveDialog").mockResolvedValue(target);
    const writeFile = vi.spyOn(workspace.fs, "writeFile");
    const showWarningMessage = vi.spyOn(window, "showWarningMessage");
    const showInformationMessage = vi.spyOn(window, "showInformationMessage");
    const h = await openBoard(fakeDocument("/boards/checkout.storm", "title A\n"));

    await h.receive({ type: "export", format: "png", data: PNG_BASE64, fontFallback: true });

    expect(writeFile).toHaveBeenCalledTimes(1);
    expect(showWarningMessage).toHaveBeenCalledWith(
      "Exported checkout.png in a system font. Geist couldn't be embedded.",
      revealFileLabel(process.platform),
    );
    expect(showInformationMessage).not.toHaveBeenCalled();
  });

  it("shows the error a failed export in the webview reports", async () => {
    const showErrorMessage = vi.spyOn(window, "showErrorMessage");
    const h = await openBoard(fakeDocument("/boards/checkout.storm", "title A\n"));

    await h.receive({
      type: "error",
      message: "Couldn't export the board as PNG. Try again, or export it as SVG.",
    });

    expect(showErrorMessage).toHaveBeenCalledWith(
      "Couldn't export the board as PNG. Try again, or export it as SVG.",
    );
  });
});

function htmlTag(html: string): string {
  return /<html[^>]*>/.exec(html)?.[0] ?? "";
}

describe("the board editor: webview HTML", () => {
  it("writes the CSP with a nonce, and the same nonce on the one script", async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));
    const { html } = h.webview;

    const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";
    const nonce = /script-src 'nonce-([A-Za-z0-9]+)'/.exec(csp)?.[1];
    expect(csp).toContain("default-src 'none'");
    expect(csp).toContain("font-src vscode-webview://unit data:");
    expect(csp).toContain("style-src vscode-webview://unit 'unsafe-inline'");
    expect(nonce).toMatch(/^[A-Za-z0-9]{32}$/);
    expect(html.match(/<script /g)).toHaveLength(1);
    expect(html).toContain(`<script nonce="${nonce}" src="file:/ext/dist/webview.js">`);
    expect(html).toContain('href="file:/ext/dist/webview.css"');
  });

  it('puts lang, the document class and data-cd-theme="light" on <html> before the first paint', async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));

    expect(htmlTag(h.webview.html)).toBe(
      '<html lang="en" class="cd-shell-document" data-cd-theme="light">',
    );
  });

  it("renders the shell root as the only element of <body>", async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));

    expect(/<body>\s*<div id="app"><\/div>\s*<script /.test(h.webview.html)).toBe(true);
  });

  it("stays light in a dark VS Code theme and passes high contrast", async () => {
    vscodeMock.setColorThemeKind(ColorThemeKind.Dark);
    const dark = await openBoard(fakeDocument("/a.storm", "title A\n"));
    vscodeMock.setColorThemeKind(ColorThemeKind.HighContrast);
    const highContrast = await openBoard(fakeDocument("/b.storm", "title B\n"));

    expect(htmlTag(dark.webview.html)).toContain('data-cd-theme="light"');
    expect(htmlTag(dark.webview.html)).not.toContain("data-cd-kontrast");
    expect(htmlTag(highContrast.webview.html)).toContain(
      'data-cd-theme="light" data-cd-kontrast="hoch"',
    );
  });

  it("keeps the webview scripts and the dist folder as the only local resource", async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));

    expect(h.webview.options).toEqual({
      enableScripts: true,
      localResourceRoots: [expect.objectContaining({ path: "/ext/dist" })],
    });
  });
});

describe("the board editor: theme bridge", () => {
  it("posts the resolved appearance on a theme change, light for a light-only board", async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));

    vscodeMock.setColorThemeKind(ColorThemeKind.HighContrast);

    expect(h.posted).toContainEqual({
      type: "modelerShell.appearance",
      appearance: { theme: "light", kontrast: "hoch" },
    });
  });

  it("re-sends the appearance when a hidden board becomes visible again", async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));
    h.setViewState({ visible: false, active: false });
    const before = h.posted.length;

    h.setViewState({ visible: true, active: true });

    expect(h.posted.slice(before)).toEqual([
      { type: "modelerShell.appearance", appearance: { theme: "light" } },
    ]);
  });

  it("stops posting once the panel is disposed", async () => {
    const h = await openBoard(fakeDocument("/a.storm", "title A\n"));
    h.dispose();
    const before = h.posted.length;

    vscodeMock.setColorThemeKind(ColorThemeKind.Dark);

    expect(h.posted).toHaveLength(before);
  });
});

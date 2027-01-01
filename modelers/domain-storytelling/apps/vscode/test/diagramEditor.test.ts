import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { revealFileLabel } from "@miragon/modeler-shell/vscode/extension";
import {
  ColorThemeKind,
  Uri,
  type WorkspaceEdit,
  vscodeMock,
  window,
  workspace,
} from "./__mocks__/vscode";
import {
  fakeDocument,
  flushPromises,
  installEchoingApplyEdit,
  openDiagram,
  resetApplyEdit,
} from "./fakes";
import { newModelText } from "@miragon/domain-storytelling-schema-model";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";

/**
 * The diagram editor on the shell's document plumbing, from the extension host's side: graphical
 * edits the webview produces come back as `onDidChangeTextDocument` and must be swallowed (not
 * re-imported), while genuinely external edits must reach the webview exactly once; the Problems
 * view and the pill follow the document. Verified black-box via posted messages.
 */

beforeEach(() => vscodeMock.reset());
afterEach(() => {
  resetApplyEdit();
  vi.restoreAllMocks();
});

const named = (name: string): string => newModelText(name);
const DOC_A = newModelText("A");
const DOC_B = newModelText("B");
const PNG_BASE64 = Buffer.from("png!").toString("base64");

describe("the diagram editor: document sync", () => {
  it("posts init with the document text on `ready`, then the problem count", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    const h = await openDiagram(doc);

    await h.receive({ type: "ready" });

    expect(h.posted).toEqual([
      { type: "init", text: named("A") },
      { type: "problems", count: 0, errors: 0 },
    ]);
  });

  it("swallows the echo of the webview’s own edit (no `update` posted back)", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    installEchoingApplyEdit(doc);
    const h = await openDiagram(doc);

    await h.receive({ type: "edit", text: named("B") });

    expect(doc.getText()).toBe(named("B"));
    expect(h.updates()).toEqual([]);
  });

  it("writes one minimal edit: only the changed line, so a text editor beside keeps its cursor", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    const applied = installEchoingApplyEdit(doc);
    const h = await openDiagram(doc);

    await h.receive({ type: "edit", text: named("B") });

    expect(applied).toHaveLength(1);
    expect(applied[0]!.edits).toHaveLength(1);
    expect(applied[0]!.edits[0]!.text).toBe('    "title": "B",\n');
  });

  it("suppresses the echoes of two edits sent without waiting for each other", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    installEchoingApplyEdit(doc);
    const h = await openDiagram(doc);

    await Promise.all([
      h.receive({ type: "edit", text: named("B") }),
      h.receive({ type: "edit", text: named("C") }),
    ]);

    expect(doc.getText()).toBe(named("C"));
    expect(h.updates()).toEqual([]);
  });

  it("recognizes the echo when the document uses CRLF line breaks", async () => {
    const doc = fakeDocument("/a.egn", named("A").replace(/\n/g, "\r\n"));
    installEchoingApplyEdit(doc);
    workspace.applyEdit = ((original) => (edit: WorkspaceEdit) => {
      for (const change of edit.edits) change.text = change.text.replace(/\n/g, "\r\n");
      return original(edit);
    })(workspace.applyEdit);
    const h = await openDiagram(doc);

    await h.receive({ type: "edit", text: named("B") });

    expect(doc.getText()).toBe(named("B").replace(/\n/g, "\r\n"));
    expect(h.updates()).toEqual([]);
  });

  it("forwards a genuinely external change as exactly one `update`", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    const h = await openDiagram(doc);

    doc.set(named("External"));
    vscodeMock.fireDidChangeTextDocument(doc);

    expect(h.updates()).toEqual([named("External")]);
  });

  it("does not applyEdit for a no-op edit (text equals current document)", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    const applyEdit = vi.fn((_edit: WorkspaceEdit) => Promise.resolve(true));
    workspace.applyEdit = applyEdit;
    const h = await openDiagram(doc);

    await h.receive({ type: "edit", text: named("A") });

    expect(applyEdit).not.toHaveBeenCalled();
  });

  it("shows the document again when VS Code refused the edit, since the canvas shows it already", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    workspace.applyEdit = (_edit: WorkspaceEdit) => Promise.resolve(false);
    const h = await openDiagram(doc);

    await h.receive({ type: "edit", text: named("B") });

    expect(doc.getText()).toBe(named("A"));
    expect(h.updates()).toEqual([named("A")]);
  });

  it("forwards a later change to the refused text (it is no echo then)", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    workspace.applyEdit = (_edit: WorkspaceEdit) => Promise.resolve(false);
    const h = await openDiagram(doc);

    await h.receive({ type: "edit", text: named("B") });
    doc.set(named("B"));
    vscodeMock.fireDidChangeTextDocument(doc);

    expect(h.updates()).toEqual([named("A"), named("B")]);
  });

  it("posts nothing for a change event without content changes (save, dirty state)", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    const h = await openDiagram(doc);

    vscodeMock.fireDidChangeTextDocument(doc, []);

    expect(h.updates()).toEqual([]);
  });
});

describe("the diagram editor: problems", () => {
  it("fills the Problems view and the pill while the file is invalid, and clears both after", async () => {
    const doc = fakeDocument("/a.egn", named("A"));
    const h = await openDiagram(doc);
    await h.receive({ type: "ready" });
    const collection = vscodeMock.diagnosticCollections()[0]!;

    doc.set('{ "domainStory": { ');
    vscodeMock.fireDidChangeTextDocument(doc);
    const found = collection.get(doc.uri)?.length ?? 0;
    expect(found).toBeGreaterThan(0);
    // Every finding is an error: each one keeps the file from opening on the canvas.
    expect(h.messagesOfType("problems").at(-1)).toEqual({
      type: "problems",
      count: found,
      errors: found,
    });

    doc.set(named("A"));
    vscodeMock.fireDidChangeTextDocument(doc);
    expect(collection.get(doc.uri)).toEqual([]);
    expect(h.messagesOfType("problems").at(-1)).toEqual({ type: "problems", count: 0, errors: 0 });
  });

  it("checks the document when the editor opens, before the webview is ready", async () => {
    const doc = fakeDocument("/a.egn", "{");
    const h = await openDiagram(doc);

    expect(vscodeMock.diagnosticCollections()[0]!.get(doc.uri)?.length).toBeGreaterThan(0);
    expect(h.messagesOfType("problems")).toEqual([]);
  });

  it("drops the diagram's problems when its editor closes", async () => {
    const doc = fakeDocument("/a.egn", "{");
    const h = await openDiagram(doc);
    const collection = vscodeMock.diagnosticCollections()[0]!;
    expect(collection.has(doc.uri)).toBe(true);

    h.dispose();

    expect(collection.has(doc.uri)).toBe(false);
  });

  it("posts the count again to a webview that reloaded, which forgot it", async () => {
    const doc = fakeDocument("/a.egn", "{");
    const h = await openDiagram(doc);
    await h.receive({ type: "ready" });
    const [first] = h.messagesOfType("problems");
    expect(first!.count).toBeGreaterThan(0);

    await h.receive({ type: "ready" });

    expect(h.messagesOfType("problems")).toEqual([first, first]);
  });

  it("posts no notification for an invalid file", async () => {
    const doc = fakeDocument("/a.egn", "{");
    const showErrorMessage = vi.spyOn(
      (await import("./__mocks__/vscode")).window,
      "showErrorMessage",
    );
    const h = await openDiagram(doc);
    await h.receive({ type: "ready" });

    expect(showErrorMessage).not.toHaveBeenCalled();
  });

  it("opens the Problems view from the pill", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", named("A")));

    await h.receive({ type: "showProblems" });

    expect(vscodeMock.executedCommands()).toContainEqual(["workbench.actions.view.problems"]);
  });
});

describe("the diagram editor: Insert example", () => {
  it("writes the example as one edit and sends it back as an update, so the canvas fits it", async () => {
    const doc = fakeDocument("/a.egn", named("Mine"));
    const applied = installEchoingApplyEdit(doc);
    const h = await openDiagram(doc);

    await h.receive({ type: "insertExample" });
    await flushPromises();

    expect(applied).toHaveLength(1);
    expect(JSON.parse(doc.getText())).toMatchObject({ domainStory: { title: "Mine" } });
    expect(JSON.parse(doc.getText()).domainStory.businessObjects.length).toBeGreaterThan(0);
    expect(h.updates()).toEqual([doc.getText()]);
  });

  it("leaves a story that gained content meanwhile alone", async () => {
    const withContent = EXAMPLE_DOCUMENT;
    const doc = fakeDocument("/a.egn", withContent);
    const applied = installEchoingApplyEdit(doc);
    const h = await openDiagram(doc);

    await h.receive({ type: "insertExample" });
    await flushPromises();

    expect(applied).toEqual([]);
    expect(doc.getText()).toBe(withContent);
    expect(h.updates()).toEqual([]);
  });
});

function htmlTag(html: string): string {
  return /<html[^>]*>/.exec(html)?.[0] ?? "";
}

describe("the diagram editor: webview HTML", () => {
  it("writes the CSP with a nonce, and the same nonce on the one script", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));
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
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));

    expect(htmlTag(h.webview.html)).toBe(
      '<html lang="en" class="cd-shell-document" data-cd-theme="light">',
    );
  });

  it("renders the shell root as the only element of <body>", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));

    expect(/<body>\s*<div id="app"><\/div>\s*<script /.test(h.webview.html)).toBe(true);
  });

  it("stays light in a dark VS Code theme and passes high contrast", async () => {
    vscodeMock.setColorThemeKind(ColorThemeKind.Dark);
    const dark = await openDiagram(fakeDocument("/a.egn", DOC_A));
    vscodeMock.setColorThemeKind(ColorThemeKind.HighContrast);
    const highContrast = await openDiagram(fakeDocument("/b.egn", DOC_B));

    expect(htmlTag(dark.webview.html)).toContain('data-cd-theme="light"');
    expect(htmlTag(dark.webview.html)).not.toContain("data-cd-kontrast");
    expect(htmlTag(highContrast.webview.html)).toContain(
      'data-cd-theme="light" data-cd-kontrast="hoch"',
    );
  });

  it("keeps the webview scripts and the dist folder as the only local resource", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));

    expect(h.webview.options).toEqual({
      enableScripts: true,
      localResourceRoots: [expect.objectContaining({ path: "/ext/dist" })],
    });
  });
});

describe("the diagram editor: theme bridge", () => {
  it("posts the resolved appearance on a theme change, light for a light-only diagram", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));

    vscodeMock.setColorThemeKind(ColorThemeKind.HighContrast);

    expect(h.posted).toContainEqual({
      type: "modelerShell.appearance",
      appearance: { theme: "light", kontrast: "hoch" },
    });
  });

  it("re-sends the appearance when a hidden diagram becomes visible again", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));
    h.setViewState({ visible: false, active: false });
    const before = h.posted.length;

    h.setViewState({ visible: true, active: true });

    expect(h.posted.slice(before)).toEqual([
      { type: "modelerShell.appearance", appearance: { theme: "light" } },
    ]);
  });

  it("stops posting once the panel is disposed", async () => {
    const h = await openDiagram(fakeDocument("/a.egn", DOC_A));
    h.dispose();
    const before = h.posted.length;

    vscodeMock.setColorThemeKind(ColorThemeKind.Dark);

    expect(h.posted).toHaveLength(before);
  });
});

describe("an export of the diagram editor, through the shell's save dialog", () => {
  it.each([
    ["png", "/stories/checkout.egn", "Export as PNG", "PNG image", "/stories/checkout.png"],
    ["svg", "/stories/checkout.egn", "Export as SVG", "SVG image", "/stories/checkout.svg"],
  ] as const)(
    "suggests the %s of %s beside it",
    async (format, source, title, filter, suggested) => {
      const showSaveDialog = vi.spyOn(window, "showSaveDialog");
      const h = await openDiagram(fakeDocument(source, DOC_A));

      await h.receive({ type: "export", format, data: PNG_BASE64 });

      expect(showSaveDialog).toHaveBeenCalledWith({
        title,
        saveLabel: "Export",
        filters: { [filter]: [format] },
        defaultUri: expect.objectContaining({ path: suggested }),
      });
    },
  );

  it("suggests domain-story in the first workspace folder for a story that is no file", async () => {
    workspace.workspaceFolders = [{ uri: Uri.parse("file:/workspace") }];
    const showSaveDialog = vi.spyOn(window, "showSaveDialog");
    const diagram = fakeDocument("/Untitled-1", DOC_A);
    diagram.uri = Uri.parse("untitled:Untitled-1");
    const h = await openDiagram(diagram);

    await h.receive({ type: "export", format: "svg", data: "<svg/>" });

    expect(showSaveDialog.mock.calls[0]![0]).toMatchObject({
      defaultUri: { path: "/workspace/domain-story.svg" },
    });
  });

  it("writes the PNG's bytes and names the file with the action that reveals it", async () => {
    const target = Uri.parse("file:/stories/checkout.png");
    vi.spyOn(window, "showSaveDialog").mockResolvedValue(target);
    const writeFile = vi.spyOn(workspace.fs, "writeFile");
    const reveal = revealFileLabel(process.platform);
    const showInformationMessage = vi
      .spyOn(window, "showInformationMessage")
      .mockResolvedValue(reveal);
    const h = await openDiagram(fakeDocument("/stories/checkout.egn", DOC_A));

    await h.receive({ type: "export", format: "png", data: PNG_BASE64 });

    expect(Buffer.from(writeFile.mock.calls[0]![1]).toString()).toBe("png!");
    expect(showInformationMessage).toHaveBeenCalledWith("Exported checkout.png.", reveal);
    expect(vscodeMock.executedCommands()).toContainEqual(["revealFileInOS", target]);
  });

  it("warns instead of confirming when the PNG's labels fell back to the system font", async () => {
    vi.spyOn(window, "showSaveDialog").mockResolvedValue(Uri.parse("file:/stories/checkout.png"));
    const showWarningMessage = vi.spyOn(window, "showWarningMessage");
    const showInformationMessage = vi.spyOn(window, "showInformationMessage");
    const h = await openDiagram(fakeDocument("/stories/checkout.egn", DOC_A));

    await h.receive({ type: "export", format: "png", data: PNG_BASE64, fontFallback: true });

    expect(showWarningMessage).toHaveBeenCalledWith(
      "Exported checkout.png in a system font. Geist couldn't be embedded.",
      revealFileLabel(process.platform),
    );
    expect(showInformationMessage).not.toHaveBeenCalled();
  });

  it("shows the error a failed export in the webview reports", async () => {
    const showErrorMessage = vi.spyOn(window, "showErrorMessage");
    const h = await openDiagram(fakeDocument("/stories/checkout.egn", DOC_A));

    await h.receive({
      type: "error",
      message: "Couldn't export the diagram as PNG. Try again, or export it as SVG.",
    });

    expect(showErrorMessage).toHaveBeenCalledWith(
      "Couldn't export the diagram as PNG. Try again, or export it as SVG.",
    );
  });
});

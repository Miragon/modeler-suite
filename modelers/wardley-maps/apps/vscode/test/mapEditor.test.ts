import { beforeEach, describe, expect, it, afterEach, vi } from "vitest";
import {
  Uri,
  vscodeMock,
  window,
  type WorkspaceEdit,
  workspace,
  ColorThemeKind,
} from "./__mocks__/vscode";
import { WardleyDiagnostics } from "../src/diagnostics.js";
import { MAP_VIEW_TYPE } from "../src/mapEditor.js";
import {
  asTextDocument,
  fakeDocument,
  fakeToken,
  fakeWebviewPanel,
  registerMapEditorForTest,
  applyRangeEdit,
  lastEdit,
  type FakeDoc,
} from "./fakes.js";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";

describe("the map editor", () => {
  beforeEach(() => vscodeMock.reset());

  const VALID = "title Tea\ncomponent Water [0.4, 0.8]\n";
  const TYPO = "title Tea\ncompnent Water [0.4, 0.8]\n";

  async function openMap(text: string, diagnostics?: WardleyDiagnostics) {
    const { provider, editors } = registerMapEditorForTest(diagnostics);
    const doc = fakeDocument("/tea.wmap", text);
    const panel = fakeWebviewPanel();
    await provider.resolveCustomTextEditor(asTextDocument(doc), panel.panel, fakeToken);
    return { doc, panel, editors };
  }

  describe("the map editor on the shell's document plumbing", () => {
    it("registers the custom editor of the manifest", () => {
      registerMapEditorForTest();
      expect(vscodeMock.registeredEditors().map((editor) => editor.viewType)).toEqual([
        MAP_VIEW_TYPE,
      ]);
    });

    it("saves an export next to the map and confirms it", async () => {
      const { panel } = await openMap(VALID);
      vscodeMock.chooseSaveTarget(Uri.file("/tea.svg"));

      await panel.receive({ type: "export", format: "svg", data: "<svg/>" });

      const [written] = vscodeMock.writtenFiles();
      expect(written?.uri.path).toBe("/tea.svg");
      expect(new TextDecoder().decode(written?.content)).toBe("<svg/>");
      expect(vscodeMock.informationMessages()).toEqual(["Exported tea.svg."]);
    });

    it("shows the renamed-label note of the webview as an information message", async () => {
      const { panel } = await openMap(VALID);
      await panel.receive({ type: "info", message: "“Tea” already exists. Renamed to “Tea 2”." });
      expect(vscodeMock.informationMessages()).toEqual([
        "“Tea” already exists. Renamed to “Tea 2”.",
      ]);
    });

    it("counts the parser's findings as warnings on the pill, and follows a change", async () => {
      const diagnostics = new WardleyDiagnostics();
      const { doc, panel } = await openMap(VALID, diagnostics);
      await panel.receive({ type: "ready" });

      doc.set(TYPO);
      vscodeMock.fireDidChangeTextDocument(doc);

      const problems = panel.posted.filter((message) => message.type === "problems");
      expect(problems).toEqual([
        { type: "problems", count: 0, errors: 0 },
        { type: "problems", count: diagnostics.count(asTextDocument(doc).uri), errors: 0 },
      ]);
      expect(diagnostics.count(asTextDocument(doc).uri)).toBeGreaterThan(0);
      diagnostics.dispose();
    });

    it("runs a command in the map of a resource that is not focused", async () => {
      const { doc, panel, editors } = await openMap(VALID);
      panel.setActive(false);
      window.activeTextEditor = undefined;

      expect(editors.runCommand("exportPng")).toBe(false);
      expect(editors.runCommand("exportPng", asTextDocument(doc).uri)).toBe(true);
      expect(panel.posted).toContainEqual({ type: "command", name: "exportPng" });
    });
  });
});

describe("echo protection", () => {
  /**
   * Characterization of the text-editor host's echo protection: graphical edits the webview produces
   * come back as `onDidChangeTextDocument` and MUST be swallowed (not re-imported), while genuinely
   * external edits MUST reach the webview exactly once. Verified black-box via posted messages, since
   * the `suppressEcho` set is a private closure.
   */

  function newProvider() {
    return registerMapEditorForTest().provider;
  }

  /** Install a realistic `applyEdit`: apply the range replacement and fire the echo change. */
  function installEchoingApplyEdit(doc: FakeDoc): void {
    workspace.applyEdit = (edit: WorkspaceEdit) => {
      const { range, text } = lastEdit(edit);
      doc.set(applyRangeEdit(doc.getText(), range, text));
      vscodeMock.fireDidChangeTextDocument(doc);
      return Promise.resolve(true);
    };
  }

  beforeEach(() => vscodeMock.reset());
  afterEach(() => {
    workspace.applyEdit = (_edit: WorkspaceEdit) => Promise.resolve(true);
    vi.restoreAllMocks();
  });

  describe("the map editor: echo protection", () => {
    it("posts init with the document text on `ready`", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "ready" });

      expect(h.posted).toContainEqual({ type: "init", text: "title A\n" });
    });

    it("swallows the echo of the webview‑s own edit (no `update` posted back)", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      installEchoingApplyEdit(doc);
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "edit", text: "title B\n" });

      expect(doc.getText()).toBe("title B\n");
      expect(h.updates()).toEqual([]);
    });

    it("suppresses BOTH echoes for two edits in quick succession", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      installEchoingApplyEdit(doc);
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "edit", text: "title B\n" });
      await h.receive({ type: "edit", text: "title C\n" });

      expect(h.updates()).toEqual([]);
    });

    it("swallows the echo in a CRLF document, whose line breaks VS Code keeps", async () => {
      const doc = fakeDocument("/a.wmap", "title A\r\ncomponent X [0.5, 0.5]\r\n");
      installEchoingApplyEdit(doc);
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "edit", text: "title A\ncomponent X [0.6, 0.5]\n" });

      expect(doc.getText()).toBe("title A\r\ncomponent X [0.6, 0.5]\r\n");
      expect(h.updates()).toEqual([]);
    });

    it("forwards a genuinely external change as exactly one `update`", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      doc.set("title EXTERNAL\n");
      vscodeMock.fireDidChangeTextDocument(doc);

      expect(h.updates()).toEqual(["title EXTERNAL\n"]);
    });

    it("does not applyEdit for a no-op edit (text equals current document)", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      const applyEdit = vi.fn((_edit: WorkspaceEdit) => Promise.resolve(true));
      workspace.applyEdit = applyEdit;
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "edit", text: "title A\n" });

      expect(applyEdit).not.toHaveBeenCalled();
    });

    it("does NOT suppress when applyEdit fails (write rejected -> echo still forwarded)", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      workspace.applyEdit = (_edit: WorkspaceEdit) => Promise.resolve(false); // e.g. read-only file
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "edit", text: "title B\n" });
      // The canvas shows B but the document kept A: the webview is resynced to the document.
      expect(h.updates()).toEqual(["title A\n"]);
      // The write failed, so the entry was removed; a later change carrying that text is NOT an echo.
      doc.set("title B\n");
      vscodeMock.fireDidChangeTextDocument(doc);

      expect(h.updates()).toEqual(["title A\n", "title B\n"]);
    });

    it("resyncs the webview when applyEdit rejects, and keeps writing later edits", async () => {
      const doc = fakeDocument("/a.wmap", "title A\n");
      let reject = true;
      workspace.applyEdit = (edit: WorkspaceEdit) => {
        if (reject) return Promise.reject(new Error("model changed in the meantime"));
        const { range, text } = lastEdit(edit);
        doc.set(applyRangeEdit(doc.getText(), range, text));
        vscodeMock.fireDidChangeTextDocument(doc);
        return Promise.resolve(true);
      };
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      await h.receive({ type: "edit", text: "title B\n" });
      reject = false;
      await h.receive({ type: "edit", text: "title C\n" });

      expect(doc.getText()).toBe("title C\n");
      expect(h.updates()).toEqual(["title A\n"]);
    });
  });

  describe("the map editor: edits in quick succession", () => {
    it("diffs each edit against the document the previous edit produced", async () => {
      const doc = fakeDocument("/a.wmap", "title A\ncomponent X [0.5, 0.5]\n");
      // Like VS Code: the document changes only once the write has gone through the main thread.
      const writes: Array<() => void> = [];
      workspace.applyEdit = (edit: WorkspaceEdit) =>
        new Promise<boolean>((resolve) => {
          writes.push(() => {
            const { range, text } = lastEdit(edit);
            doc.set(applyRangeEdit(doc.getText(), range, text));
            vscodeMock.fireDidChangeTextDocument(doc);
            resolve(true);
          });
        });
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      const added = "title A\ncomponent Y [0.4, 0.4]\ncomponent X [0.5, 0.5]\n";
      const moved = "title A\ncomponent Y [0.4, 0.4]\ncomponent X [0.6, 0.5]\n";
      const nudged = "title A\ncomponent Y [0.4, 0.4]\ncomponent X [0.7, 0.5]\n";
      const first = h.receive({ type: "edit", text: added });
      const second = h.receive({ type: "edit", text: moved });
      const third = h.receive({ type: "edit", text: nudged });
      const settled = Promise.all([first, second, third]);
      let done = false;
      void settled.then(() => (done = true));
      while (!done) {
        await new Promise((resolve) => setTimeout(resolve, 0));
        writes.shift()?.();
      }

      expect(doc.getText()).toBe(nudged);
      expect(h.updates()).toEqual([]);
    });
  });

  describe("the map editor: minimal write-back", () => {
    const MAP = [
      "title Tea Shop",
      "// users",
      "anchor Business [0.95, 0.63]",
      "",
      "component Cup [0.73, 0.78]",
      "component Tea [0.63, 0.81]",
      "Business -> Cup",
      "",
    ].join("\n");

    it("replaces only the changed line, so a side-by-side cursor elsewhere stays put", async () => {
      const doc = fakeDocument("/a.wmap", MAP);
      const applyEdit = vi.fn((edit: WorkspaceEdit) => {
        const { range, text } = lastEdit(edit);
        doc.set(applyRangeEdit(doc.getText(), range, text));
        return Promise.resolve(true);
      });
      workspace.applyEdit = applyEdit;
      const h = fakeWebviewPanel();
      await newProvider().resolveCustomTextEditor(asTextDocument(doc), h.panel, fakeToken);

      const moved = MAP.replace("component Tea [0.63, 0.81]", "component Tea [0.64, 0.81]");
      await h.receive({ type: "edit", text: moved });

      expect(applyEdit).toHaveBeenCalledTimes(1);
      const { range, text } = lastEdit(applyEdit.mock.calls[0]![0]);
      expect(range.start).toEqual({ line: 5, character: 0 });
      expect(range.end).toEqual({ line: 6, character: 0 });
      expect(text).toBe("component Tea [0.64, 0.81]\n");
      expect(doc.getText()).toBe(moved);
    });
  });
});

describe("the example", () => {
  beforeEach(() => vscodeMock.reset());
  const { withExampleInserted } = wardleyNotation;
  const EMPTY_MAP = wardleyNotation.newModelText("New map");

  afterEach(() => {
    workspace.applyEdit = (_edit: WorkspaceEdit) => Promise.resolve(true);
  });

  describe("Insert example from the empty-file hint", () => {
    it("writes the example as ONE edit and sends it back as an update to import", async () => {
      const doc = fakeDocument("/a.wmap", EMPTY_MAP);
      const edits: WorkspaceEdit[] = [];
      workspace.applyEdit = (edit: WorkspaceEdit) => {
        edits.push(edit);
        const { range, text } = lastEdit(edit);
        doc.set(applyRangeEdit(doc.getText(), range, text));
        vscodeMock.fireDidChangeTextDocument(doc);
        return Promise.resolve(true);
      };
      const { provider } = registerMapEditorForTest();
      const panel = fakeWebviewPanel();
      await provider.resolveCustomTextEditor(asTextDocument(doc), panel.panel, fakeToken);

      await panel.receive({ type: "insertExample" });

      expect(edits).toHaveLength(1);
      expect(doc.getText()).toBe(withExampleInserted(EMPTY_MAP));
      expect(panel.updates()).toEqual([doc.getText()]);
    });
  });
});

describe("the webview HTML", () => {
  beforeEach(() => vscodeMock.reset());

  async function open() {
    const { provider } = registerMapEditorForTest();
    const panel = fakeWebviewPanel();
    await provider.resolveCustomTextEditor(
      asTextDocument(fakeDocument("/a.wmap", "title A\n")),
      panel.panel,
      fakeToken,
    );
    return { panel, html: (panel.panel.webview as { html: string }).html };
  }

  describe("the webview HTML (renderWebviewHtml of the modeler shell)", () => {
    it("writes the language, the mode before the first paint and the shell root", async () => {
      const { html } = await open();
      expect(html).toMatch(/<html lang="en" class="cd-shell-document" data-cd-theme="light"/);
      expect(html).toContain('<div id="app"></div>');
      expect(html).toContain("<title>Wardley Map</title>");
    });

    it("allows only its nonce script, and fonts and styles from the webview origin", async () => {
      const { html } = await open();
      const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)![1]!;
      expect(csp).toContain("default-src 'none'");
      expect(csp).toMatch(/script-src 'nonce-[A-Za-z0-9]+'/);
      expect(csp).toContain("font-src vscode-webview://unit");
      expect(csp).not.toContain("unsafe-eval");
      expect(html).toContain("file:/ext/dist/webview.js");
      expect(html).toContain("file:/ext/dist/webview.css");
    });

    it("keeps the map light in a dark theme and passes high contrast", async () => {
      vscodeMock.setColorThemeKind(ColorThemeKind.Dark);
      expect((await open()).html).toMatch(/data-cd-theme="light"(?! data-cd-kontrast)/);
      vscodeMock.setColorThemeKind(ColorThemeKind.HighContrast);
      expect((await open()).html).toContain('data-cd-theme="light" data-cd-kontrast="hoch"');
    });

    it("follows a theme change while the panel lives, and stops with it", async () => {
      const { panel } = await open();
      vscodeMock.setColorThemeKind(ColorThemeKind.HighContrastLight);
      expect(panel.posted).toContainEqual({
        type: "modelerShell.appearance",
        appearance: { theme: "light", kontrast: "hoch" },
      });
      panel.dispose();
      const posted = panel.posted.length;
      vscodeMock.setColorThemeKind(ColorThemeKind.Dark);
      expect(panel.posted).toHaveLength(posted);
    });

    it("never styles the webview with VS Code colours", async () => {
      expect((await open()).html).not.toMatch(/--vscode-/);
    });
  });
});

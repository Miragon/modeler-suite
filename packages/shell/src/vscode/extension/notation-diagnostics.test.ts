import { afterEach, describe, expect, it, vi } from "vitest";
import {
  NotationDiagnostics,
  type NotationDiagnosticsOptions,
  type NotationFindingLike,
} from "./notation-diagnostics.js";
import type { RangeLike, TextDocumentLike, UriLike } from "./types.js";

class FakeRange implements RangeLike {
  readonly start;
  readonly end;
  constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number) {
    this.start = { line: startLine, character: startCharacter };
    this.end = { line: endLine, character: endCharacter };
  }
}

class FakeDiagnostic {
  source?: string;
  code?: string;
  constructor(
    readonly range: RangeLike,
    readonly message: string,
    readonly severity: number,
  ) {}
}

function setup(findings: readonly NotationFindingLike[], options: NotationDiagnosticsOptions = {}) {
  const sets = new Map<string, readonly unknown[]>();
  let disposed = false;
  const vscode = {
    languages: {
      createDiagnosticCollection: (name: string) => {
        expect(name).toBe("lines");
        return {
          set: (uri: UriLike, diagnostics: readonly unknown[]) =>
            sets.set(uri.toString(), diagnostics),
          delete: (uri: UriLike) => sets.delete(uri.toString()),
          dispose: () => {
            disposed = true;
          },
        };
      },
    },
    Diagnostic: FakeDiagnostic,
    Range: FakeRange,
    DiagnosticSeverity: { Error: 0, Warning: 1, Information: 2 },
  };
  const diagnostics = new NotationDiagnostics(
    vscode,
    { findings: () => findings },
    "lines",
    options,
  );
  const text = "title Board\n  event Placed [1, 2]\nCustomer -> Nowhere";
  const uri = { scheme: "file", path: "/board.lines", toString: () => "file:///board.lines" };
  const document: TextDocumentLike = {
    uri,
    lineCount: 3,
    lineAt: (line) => ({ text: text.split("\n")[line] ?? "" }),
    getText: () => text,
  };
  return { diagnostics, document, sets, isDisposed: () => disposed };
}

describe("NotationDiagnostics", () => {
  it("marks a finding's line from its first character, keeps its code and counts its errors", () => {
    const { diagnostics, document, sets } = setup([
      { code: "event-coordinates", severity: "warning", line: 2, message: "bad coordinates" },
      { code: "arrow-unknown-end", severity: "error", line: 3, message: "no Nowhere" },
    ]);
    expect(diagnostics.refresh(document)).toEqual({ count: 2, errors: 1 });
    expect(sets.get("file:///board.lines")).toEqual([
      expect.objectContaining({
        message: "bad coordinates",
        severity: 1,
        source: "lines",
        code: "event-coordinates",
        range: new FakeRange(1, 2, 1, 21),
      }),
      expect.objectContaining({ severity: 0, range: new FakeRange(2, 0, 2, 19) }),
    ]);
  });

  it("marks a finding's range where the parser knows it, and keeps a line beyond the text on the last", () => {
    const { diagnostics, document, sets } = setup([
      { code: "a-range", severity: "warning", line: 2, column: 9, endColumn: 15, message: "m" },
      { code: "past-end", severity: "warning", line: 9, message: "m" },
    ]);
    diagnostics.refresh(document);
    expect(sets.get("file:///board.lines")).toEqual([
      expect.objectContaining({ range: new FakeRange(1, 8, 1, 14) }),
      expect.objectContaining({ range: new FakeRange(2, 0, 2, 19) }),
    ]);
  });

  it("puts the code prefix before each finding's code", () => {
    const { diagnostics, document, sets } = setup(
      [{ code: "name-duplicate", severity: "error", line: 1, message: "m" }],
      { codePrefix: "lines." },
    );
    diagnostics.refresh(document);
    expect(sets.get("file:///board.lines")).toEqual([
      expect.objectContaining({ code: "lines.name-duplicate", source: "lines" }),
    ]);
  });

  it("lists information beside the findings, out of the pill's counts", () => {
    const { diagnostics, document, sets } = setup(
      [{ code: "arrow-unknown-end", severity: "error", line: 3, message: "no Nowhere" }],
      { informationFindings: () => [{ code: "view-kept", line: 1, message: "kept for later" }] },
    );
    expect(diagnostics.refresh(document)).toEqual({ count: 1, errors: 1 });
    expect(sets.get("file:///board.lines")).toEqual([
      expect.objectContaining({ code: "arrow-unknown-end", severity: 0 }),
      expect.objectContaining({
        code: "view-kept",
        message: "kept for later",
        severity: 2,
        range: new FakeRange(0, 0, 0, 11),
      }),
    ]);
  });

  it("drops a document's entry when its editor closes, and its collection on dispose", () => {
    const { diagnostics, document, sets, isDisposed } = setup([
      { code: "x-y", severity: "warning", line: 1, message: "m" },
    ]);
    diagnostics.refresh(document);
    diagnostics.clear(document);
    expect(sets.size).toBe(0);
    diagnostics.dispose();
    expect(isDisposed()).toBe(true);
  });

  it("adds the host's findings after the notation's, in the same collection and counts", () => {
    const { diagnostics, document, sets } = setup(
      [{ code: "x-y", severity: "warning", line: 1, message: "notation" }],
      {
        hostFindings: (checked) => [
          {
            code: "link-target-not-found",
            severity: "warning",
            line: 3,
            column: 13,
            endColumn: 20,
            message: `${checked.uri.toString()} links nowhere`,
          },
        ],
      },
    );
    expect(diagnostics.refresh(document)).toEqual({ count: 2, errors: 0 });
    expect(sets.get("file:///board.lines")).toEqual([
      expect.objectContaining({ message: "notation" }),
      expect.objectContaining({
        message: "file:///board.lines links nowhere",
        code: "link-target-not-found",
        source: "lines",
        range: new FakeRange(2, 12, 2, 19),
      }),
    ]);
  });
});

/** A text document VS Code holds open, and `vscode.workspace` as the open-documents check reads it. */
class FakeOpenDocument {
  constructor(
    readonly uri: UriLike,
    private text: string,
  ) {}

  getText(): string {
    return this.text;
  }

  setText(text: string): void {
    this.text = text;
  }
}

function openDocumentsSetup(...alreadyOpen: FakeOpenDocument[]) {
  const sets = new Map<string, readonly FakeDiagnostic[]>();
  const listeners = {
    open: [] as ((document: FakeOpenDocument) => unknown)[],
    change: [] as ((event: { document: FakeOpenDocument }) => unknown)[],
    close: [] as ((document: FakeOpenDocument) => unknown)[],
  };
  let subscriptions = 0;
  const subscribe = <T>(list: T[], listener: T) => {
    list.push(listener);
    subscriptions += 1;
    return { dispose: () => (subscriptions -= 1) };
  };
  const workspace = {
    textDocuments: alreadyOpen,
    onDidOpenTextDocument: (listener: (document: FakeOpenDocument) => unknown) =>
      subscribe(listeners.open, listener),
    onDidChangeTextDocument: (listener: (event: { document: FakeOpenDocument }) => unknown) =>
      subscribe(listeners.change, listener),
    onDidCloseTextDocument: (listener: (document: FakeOpenDocument) => unknown) =>
      subscribe(listeners.close, listener),
  };
  const vscode = {
    languages: {
      createDiagnosticCollection: () => ({
        set: (uri: UriLike, diagnostics: readonly FakeDiagnostic[]) =>
          sets.set(uri.toString(), diagnostics),
        delete: (uri: UriLike) => sets.delete(uri.toString()),
        dispose: () => undefined,
      }),
    },
    Diagnostic: FakeDiagnostic,
    Range: FakeRange,
    DiagnosticSeverity: { Error: 0, Warning: 1 },
  };
  // Every line that says "bad" is a warning; a document of the notation starts with "lines".
  const notation = {
    findings: (text: string): NotationFindingLike[] =>
      text
        .split("\n")
        .flatMap((line, index) =>
          line.includes("bad")
            ? [{ code: "line-bad", severity: "warning" as const, line: index + 1, message: "bad" }]
            : [],
        ),
  };
  const diagnostics = new NotationDiagnostics(vscode, notation, "lines", {
    checkOpenDocuments: {
      workspace,
      isChecked: (document) =>
        document.uri.path.endsWith(".lines") && document.getText().startsWith("lines"),
    },
  });
  const findingsOf = (document: FakeOpenDocument) => sets.get(document.uri.toString());
  return {
    diagnostics,
    findingsOf,
    subscriptions: () => subscriptions,
    open(document: FakeOpenDocument) {
      for (const listener of listeners.open) listener(document);
    },
    type(document: FakeOpenDocument, text: string) {
      document.setText(text);
      for (const listener of listeners.change) listener({ document });
    },
    close(document: FakeOpenDocument) {
      for (const listener of listeners.close) listener(document);
    },
  };
}

function fileUri(path: string, scheme = "file"): UriLike {
  return { scheme, path, toString: () => `${scheme}://${path}` };
}

describe("NotationDiagnostics with checkOpenDocuments", () => {
  afterEach(() => vi.useRealTimers());

  it("checks the documents of the notation open at the start and when they open, until they close", () => {
    const board = new FakeOpenDocument(fileUri("/board.lines"), "lines\nbad");
    const notes = new FakeOpenDocument(fileUri("/notes.txt"), "lines\nbad");
    const setup = openDocumentsSetup(board, notes);
    const later = new FakeOpenDocument(fileUri("/later.lines"), "lines\nbad\nbad");
    const other = new FakeOpenDocument(fileUri("/other.lines"), "other\nbad");

    setup.open(later);
    setup.open(other);

    expect(setup.findingsOf(board)).toHaveLength(1);
    expect(setup.findingsOf(later)).toHaveLength(2);
    expect(setup.findingsOf(notes)).toBeUndefined();
    expect(setup.findingsOf(other)).toBeUndefined();
    setup.close(board);
    expect(setup.findingsOf(board)).toBeUndefined();
    setup.diagnostics.dispose();
  });

  it("reads a document again once typing pauses, and drops one that is no document of the notation any longer", () => {
    vi.useFakeTimers();
    const board = new FakeOpenDocument(fileUri("/board.lines"), "lines\nbad");
    const setup = openDocumentsSetup(board);

    setup.type(board, "lines\nfine");
    expect(setup.findingsOf(board)).toHaveLength(1);
    vi.advanceTimersByTime(250);
    expect(setup.findingsOf(board)).toHaveLength(0);

    setup.type(board, "other\nbad");
    vi.advanceTimersByTime(250);
    expect(setup.findingsOf(board)).toBeUndefined();
    setup.diagnostics.dispose();
  });

  it("awaits no pause in typing for a document it never checks", () => {
    vi.useFakeTimers();
    const setup = openDocumentsSetup();
    setup.type(new FakeOpenDocument(fileUri("extension-output-1", "output"), "lines\nbad"), "x");
    setup.type(new FakeOpenDocument(fileUri("/notes.txt"), "lines\nbad"), "lines");

    expect(vi.getTimerCount()).toBe(0);
    setup.diagnostics.dispose();
  });

  it("checks what an editor holds whatever it is, and keeps it after the editor closes only while it is the notation's", () => {
    vi.useFakeTimers();
    const other = new FakeOpenDocument(fileUri("/other.lines"), "other\nbad");
    const board = new FakeOpenDocument(fileUri("/board.lines"), "lines\nbad");
    const setup = openDocumentsSetup(other, board);

    expect(setup.diagnostics.refresh(other)).toEqual({ count: 1, errors: 0 });
    setup.type(other, "other\nbad\nbad");
    expect(vi.getTimerCount()).toBe(0);
    setup.diagnostics.clear(other);
    expect(setup.findingsOf(other)).toBeUndefined();

    setup.diagnostics.refresh(board);
    setup.diagnostics.clear(board);
    expect(setup.findingsOf(board)).toHaveLength(1);
    setup.diagnostics.dispose();
  });

  it("lets go of the workspace's events and its pauses on dispose", () => {
    vi.useFakeTimers();
    const board = new FakeOpenDocument(fileUri("/board.lines"), "lines\nbad");
    const setup = openDocumentsSetup(board);
    setup.type(board, "lines");

    setup.diagnostics.dispose();

    expect(setup.subscriptions()).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

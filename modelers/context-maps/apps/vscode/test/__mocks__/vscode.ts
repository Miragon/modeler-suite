/**
 * Thin in-repo mock of the ambient `vscode` module. Vitest aliases `vscode` to this file (see
 * vitest.config.ts) so the extension host's logic can be unit-tested in Node without launching
 * VS Code. Only the API surface the host uses is implemented; tests drive it through `vscodeMock`,
 * which is NOT part of the real API.
 */

export class Disposable {
  constructor(private readonly onDispose: () => void) {}
  static from(...disposables: Array<{ dispose(): unknown }>): Disposable {
    return new Disposable(() => {
      for (const disposable of disposables) disposable.dispose();
    });
  }
  dispose(): void {
    this.onDispose();
  }
}

export class EventEmitter<T> {
  private readonly listeners = new Set<(event: T) => void>();
  readonly event = (listener: (event: T) => void): Disposable => {
    this.listeners.add(listener);
    return new Disposable(() => this.listeners.delete(listener));
  };
  fire(event: T): void {
    for (const listener of [...this.listeners]) listener(event);
  }
  dispose(): void {
    this.listeners.clear();
  }
}

export class CancellationError extends Error {}

export class Position {
  constructor(
    readonly line: number,
    readonly character: number,
  ) {}
}

export class Range {
  readonly start: Position;
  readonly end: Position;
  constructor(start: Position, end: Position);
  constructor(startLine: number, startCharacter: number, endLine: number, endCharacter: number);
  constructor(
    startOrLine: Position | number,
    endOrCharacter: Position | number,
    endLine?: number,
    endCharacter?: number,
  ) {
    if (typeof startOrLine === "number" && typeof endOrCharacter === "number") {
      this.start = new Position(startOrLine, endOrCharacter);
      this.end = new Position(endLine ?? startOrLine, endCharacter ?? endOrCharacter);
    } else {
      this.start = startOrLine as Position;
      this.end = endOrCharacter as Position;
    }
  }
}

export class WorkspaceEdit {
  readonly edits: Array<{ uri: Uri; range: Range; text: string }> = [];
  replace(uri: Uri, range: Range, text: string): void {
    this.edits.push({ uri, range, text });
  }
}

export class Uri {
  private constructor(
    readonly scheme: string,
    readonly path: string,
  ) {}
  static file(path: string): Uri {
    return new Uri("file", path);
  }
  static parse(value: string): Uri {
    const colon = value.indexOf(":");
    return colon >= 0 ? new Uri(value.slice(0, colon), value.slice(colon + 1)) : Uri.file(value);
  }
  static joinPath(base: Uri, ...segments: string[]): Uri {
    return new Uri(base.scheme, [base.path.replace(/\/$/, ""), ...segments].join("/"));
  }
  with(change: { scheme?: string; path?: string }): Uri {
    return new Uri(change.scheme ?? this.scheme, change.path ?? this.path);
  }
  toString(): string {
    return `${this.scheme}:${this.path}`;
  }
}

export enum DiagnosticSeverity {
  Error = 0,
  Warning = 1,
  Information = 2,
  Hint = 3,
}

export class Diagnostic {
  source?: string;
  code?: string | number;
  constructor(
    readonly range: Range,
    readonly message: string,
    readonly severity: DiagnosticSeverity = DiagnosticSeverity.Error,
  ) {}
}

export enum ViewColumn {
  Active = -1,
  Beside = -2,
}

/** The input of a custom editor's tab. */
export class TabInputCustom {
  constructor(
    readonly uri: Uri,
    readonly viewType: string,
  ) {}
}

interface MockTab {
  readonly input: unknown;
  readonly group: MockTabGroup;
}

interface MockTabGroup {
  readonly viewColumn: number;
  readonly tabs: MockTab[];
  activeTab: MockTab | undefined;
}

/** The layout `vscodeMock.setTabGroups` describes: one entry per group, in view column order. */
export interface TabGroupLayout {
  /** The inputs of the group's tabs; the walkthrough's is none of the API's input types. */
  readonly inputs: readonly unknown[];
  /** The index of the tab the group shows. */
  readonly activeTab?: number;
  /** The active group (default: the first). */
  readonly active?: boolean;
}

function tabGroupsOf(layout: readonly TabGroupLayout[]): MockTabGroup[] {
  return layout.map((entry, index) => {
    const group: MockTabGroup = { viewColumn: index + 1, tabs: [], activeTab: undefined };
    group.tabs.push(...entry.inputs.map((input) => ({ input, group })));
    group.activeTab = entry.activeTab === undefined ? undefined : group.tabs[entry.activeTab];
    return group;
  });
}

let tabGroups: MockTabGroup[] = tabGroupsOf([{ inputs: [] }]);
let activeTabGroupIndex = 0;

export class MockDiagnosticCollection {
  private readonly entries = new Map<string, readonly Diagnostic[]>();
  constructor(readonly name: string) {}
  set(uri: Uri, diagnostics: readonly Diagnostic[]): void {
    this.entries.set(uri.toString(), diagnostics);
  }
  get(uri: Uri): readonly Diagnostic[] | undefined {
    return this.entries.get(uri.toString());
  }
  delete(uri: Uri): void {
    this.entries.delete(uri.toString());
  }
  dispose(): void {
    this.entries.clear();
  }
}

/** A text document whose content the mock's `applyEdit` changes. */
export class MockTextDocument {
  constructor(
    readonly uri: Uri,
    private text: string,
  ) {}
  getText(): string {
    return this.text;
  }
  get lineCount(): number {
    return this.text.split(/\r\n|\n/).length;
  }
  /** The line without its line break, as VS Code reports it; throws past the last line, too. */
  lineAt(line: number): { text: string } {
    const text = this.text.split(/\r\n|\n/)[line];
    if (text === undefined) throw new Error(`Illegal value for \`line\`: ${line}`);
    return { text };
  }
  /** For `vscodeMock.replaceText`, which fires the change event. */
  set(text: string): void {
    this.text = text;
  }
  /** Applies a recorded edit the way VS Code does, '\n' turned into the document's line break. */
  apply(range: Range, inserted: string): void {
    const lineBreak = this.text.includes("\r\n") ? "\r\n" : "\n";
    const lines = this.text.split(/\r\n|\n/);
    const offset = (position: Position): number =>
      lines.slice(0, position.line).reduce((sum, line) => sum + line.length + lineBreak.length, 0) +
      position.character;
    this.text =
      this.text.slice(0, offset(range.start)) +
      inserted.replace(/\n/g, lineBreak) +
      this.text.slice(offset(range.end));
  }
}

const documentChanges = new EventEmitter<{ document: unknown; contentChanges: unknown[] }>();
const documents = new Map<string, MockTextDocument>();
const appliedEdits: WorkspaceEdit[] = [];
let editsRefused = false;

export const workspace = {
  workspaceFolders: undefined as ReadonlyArray<{ uri: Uri }> | undefined,
  onDidChangeTextDocument(
    listener: (event: { document: unknown; contentChanges: unknown[] }) => void,
  ): Disposable {
    return documentChanges.event(listener);
  },
  onDidChangeConfiguration(): Disposable {
    return new Disposable(() => undefined);
  },
  getConfiguration(): { get<T>(key: string): T | undefined } {
    return { get: () => undefined };
  },
  applyEdit(edit: WorkspaceEdit): Promise<boolean> {
    if (editsRefused) return Promise.resolve(false);
    appliedEdits.push(edit);
    for (const { uri, range, text } of edit.edits) {
      const document = documents.get(uri.toString());
      if (!document) continue;
      document.apply(range, text);
      documentChanges.fire({ document, contentChanges: [{ range, text }] });
    }
    return Promise.resolve(true);
  },
  fs: {
    written: [] as Array<{ uri: Uri; content: Uint8Array }>,
    /** The paths a `stat` finds: every file written, and the ones `vscodeMock.addFile` puts there. */
    existing: new Set<string>(),
    writeFile(uri: Uri, content: Uint8Array): Promise<void> {
      workspace.fs.written.push({ uri, content });
      workspace.fs.existing.add(uri.path);
      return Promise.resolve();
    },
    stat(uri: Uri): Promise<{ type: number }> {
      return workspace.fs.existing.has(uri.path)
        ? Promise.resolve({ type: 1 })
        : Promise.reject(new Error(`FileNotFound: ${uri.path}`));
    },
    readFile(): Promise<Uint8Array> {
      return Promise.resolve(new Uint8Array());
    },
    createDirectory(): Promise<void> {
      return Promise.resolve();
    },
  },
};

const registeredCommands = new Map<string, (...args: unknown[]) => unknown>();
const executedCommands: unknown[][] = [];
const customEditorProviders = new Map<string, unknown>();
interface Notification {
  level: string;
  message: string;
  items: string[];
  /** Only for a modal one. */
  modal?: true;
}

const notifications: Notification[] = [];
let saveDialogAnswer: Uri | undefined;
let notificationAnswer: string | undefined;

export const window = {
  activeColorTheme: { kind: 1 },
  activeTextEditor: undefined as { document: { uri: Uri } } | undefined,
  tabGroups: {
    get all(): readonly MockTabGroup[] {
      return tabGroups;
    },
    get activeTabGroup(): MockTabGroup {
      return tabGroups[activeTabGroupIndex]!;
    },
  },
  onDidChangeActiveColorTheme(): Disposable {
    return new Disposable(() => undefined);
  },
  showInformationMessage(message: string, ...items: string[]): Promise<string | undefined> {
    notifications.push({ level: "info", message, items });
    return Promise.resolve(notificationAnswer);
  },
  showWarningMessage(
    message: string,
    ...rest: Array<string | { modal?: boolean }>
  ): Promise<string | undefined> {
    const items = rest.filter((item): item is string => typeof item === "string");
    const modal = rest.some((item) => typeof item !== "string" && item.modal === true);
    notifications.push({ level: "warning", message, items, ...(modal ? { modal } : {}) });
    return Promise.resolve(notificationAnswer);
  },
  showErrorMessage(message: string, ...items: string[]): Promise<string | undefined> {
    notifications.push({ level: "error", message, items });
    return Promise.resolve(undefined);
  },
  showSaveDialog(): Promise<Uri | undefined> {
    return Promise.resolve(saveDialogAnswer);
  },
  showOpenDialog(): Promise<Uri[] | undefined> {
    return Promise.resolve(undefined);
  },
  registerCustomEditorProvider(viewType: string, provider: unknown): Disposable {
    customEditorProviders.set(viewType, provider);
    return new Disposable(() => customEditorProviders.delete(viewType));
  },
};

export const commands = {
  registerCommand(command: string, callback: (...args: unknown[]) => unknown): Disposable {
    registeredCommands.set(command, callback);
    return new Disposable(() => registeredCommands.delete(command));
  },
  executeCommand(command: string, ...rest: unknown[]): Promise<unknown> {
    executedCommands.push([command, ...rest]);
    return Promise.resolve(undefined);
  },
};

const diagnosticCollections: MockDiagnosticCollection[] = [];

export const languages = {
  createDiagnosticCollection(name: string): MockDiagnosticCollection {
    const collection = new MockDiagnosticCollection(name);
    diagnosticCollections.push(collection);
    return collection;
  },
};

/** Test control surface — NOT part of the real `vscode` API. */
export const vscodeMock = {
  /** A text document `applyEdit` writes into (and fires its change event for). */
  openDocument(path: string, text: string): MockTextDocument {
    const document = new MockTextDocument(Uri.file(path), text);
    documents.set(document.uri.toString(), document);
    return document;
  },
  appliedEdits(): readonly WorkspaceEdit[] {
    return appliedEdits;
  },
  /** Whether `applyEdit` refuses every edit from now on, as for a file opened read-only. */
  refuseEdits(refused: boolean): void {
    editsRefused = refused;
  },
  /** The text editor, Git or a formatter changes the document: one change event, no edit. */
  replaceText(document: MockTextDocument, text: string): void {
    document.set(text);
    documentChanges.fire({ document, contentChanges: [{ text }] });
  },
  /** A save: the dirty state changes, the text does not (a change event without content changes). */
  save(document: MockTextDocument): void {
    documentChanges.fire({ document, contentChanges: [] });
  },
  registeredCommandIds(): string[] {
    return [...registeredCommands.keys()];
  },
  /** The provider `registerCustomEditorProvider` was given for `viewType`. */
  customEditorProvider(viewType: string): unknown {
    return customEditorProviders.get(viewType);
  },
  /** Runs a registered command the way the Command Palette or a walkthrough link does. */
  runCommand(command: string, ...args: unknown[]): unknown {
    const callback = registeredCommands.get(command);
    if (!callback) throw new Error(`Command ${command} is not registered.`);
    return callback(...args);
  },
  executedCommands(): readonly unknown[][] {
    return executedCommands;
  },
  notifications(): readonly Notification[] {
    return notifications;
  },
  /** A file that is there before the test runs a command. */
  addFile(uri: Uri): void {
    workspace.fs.existing.add(uri.path);
  },
  answerSaveDialog(uri: Uri | undefined): void {
    saveDialogAnswer = uri;
  },
  answerNotification(item: string | undefined): void {
    notificationAnswer = item;
  },
  /** Lays out the editor tabs, such as the ones VS Code restored after a reload. */
  setTabGroups(layout: readonly TabGroupLayout[]): void {
    tabGroups = tabGroupsOf(layout);
    activeTabGroupIndex = Math.max(
      0,
      layout.findIndex((entry) => entry.active === true),
    );
  },
  /** Every diagnostic collection the extension created, in the order it created them. */
  diagnosticCollections(): readonly MockDiagnosticCollection[] {
    return diagnosticCollections;
  },
  reset(): void {
    diagnosticCollections.length = 0;
    tabGroups = tabGroupsOf([{ inputs: [] }]);
    activeTabGroupIndex = 0;
    documents.clear();
    appliedEdits.length = 0;
    editsRefused = false;
    registeredCommands.clear();
    customEditorProviders.clear();
    executedCommands.length = 0;
    notifications.length = 0;
    workspace.fs.written.length = 0;
    workspace.fs.existing.clear();
    workspace.workspaceFolders = undefined;
    saveDialogAnswer = undefined;
    notificationAnswer = undefined;
    documentChanges.dispose();
  },
};

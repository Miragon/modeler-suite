/**
 * The web app of the board: the board inside the suite's shell, in its web column. One document
 * is open at a time: the example, a repository in memory with the seven modelers of the suite as
 * the editors of its model nodes, or a board that was made new or opened from a file, which has
 * no repository behind it. There is no disk behind the page. What is open, and what a person
 * changed of the example, is kept in the browser's storage, and a board leaves as a download.
 */
// The sheets by name and in this order: the shell, the board, the base the renderer sheets
// share (once, with the preview rule), then the rules that make one picture of the shell and
// the board. A renderer's own sheet follows when its notation loads.
import "@miragon/modeler-shell/shell.css";
import "@miragon/board-renderer/assets/board.css";
import "board-suite-editors/base";
import "@miragon/board-host/assets/under-shell.css";
import { commandKeyLabel, defaultMessages, detectPlatform } from "@miragon/modeler-shell";
import type { BoardEditor } from "board-ide-editor";
import { type Actions, AppActions } from "./actions.js";
import { APP_NAME, WebColumns } from "./column.js";
import { EXAMPLE } from "./example.js";
import { PageConnection, type PageInput } from "./page.js";
import { AppSessions, type Session, type SessionPage } from "./session.js";
import { type KeyValueStore, type OpenDocument, type OpenStorage, Storages } from "./storage.js";

export interface AppOptions {
  /** where the open document and the example's changes are kept: the browser's local storage */
  storage: KeyValueStore;
  /** the query of the page's address: `?reset` brings the example back before the app starts */
  search?: string | undefined;
  /** the Miragon mark of the start screen: the URL of the file in the page's public folder */
  komet: string;
}

export interface App {
  /** settles once the document the page started with is on the canvas */
  readonly ready: Promise<void>;
  /** the editor of the open document: another one after New, Open, Show example and a reset */
  editor(): BoardEditor;
  /** what is open: the example's repository, or a board with none behind it */
  shown(): Session["kind"];
  /** settles once everything a person asked of the page so far is done */
  settled(): Promise<void>;
  /** ends the editor and closes its files; the element and the page are left as they were */
  destroy(): Promise<void>;
}

const NOT_KEPT = "This browser did not keep all of your changes: its storage is blocked or full.";

/**
 * The web app: the shell around the board, on the example repository or on a file.
 */
export class BoardApp implements App {
  readonly ready: Promise<void>;
  readonly #root: HTMLElement;
  readonly #page: Document;
  readonly #titleBefore: string;
  readonly #opened: OpenStorage;
  readonly #sessionPage: SessionPage;
  readonly #input: PageInput;
  #current: Session | undefined;
  #ended = false;
  // Once the browser refused a save the page says so and goes on saying it: what was not kept
  // is not there after a reload, whatever a later save does.
  #refused = false;
  // One thing at a time: a document is closed, with what its editors still write, before the
  // next one is mounted into the same element.
  #queue: Promise<void> = Promise.resolve();
  #ending: Promise<void> | undefined;

  constructor(root: HTMLElement, options: AppOptions) {
    const page = root.ownerDocument;
    this.#root = root;
    this.#page = page;
    this.#titleBefore = page.title;
    const platform = detectPlatform(navigator);
    const keys = {
      openKey: commandKeyLabel("O", platform, defaultMessages.keyNames),
      saveKey: commandKeyLabel("S", platform, defaultMessages.keyNames),
    };
    const run = this.#run;

    const opened = new Storages(options.storage).open();
    this.#opened = opened;
    this.#sessionPage = {
      root,
      kept: new Storages(options.storage).app(EXAMPLE),
      opened,
      // A view the browser did not keep is no change a person loses: the next visit is fitted.
      state: {
        read: (key) => opened.state(key),
        write: (key, value) => void opened.keepState(key, value),
      },
      saved: this.#saved,
      say: this.#say,
      column: (kind, startScreen) =>
        new WebColumns(
          { komet: options.komet, ...keys },
          {
            // The card went, and with it the button that had the focus: the board takes the keys.
            startBoard: this.#focusBoard,
            newBoard: () => void run(actions.newBoard),
            pickFile: () => input.pickFile(),
            showExample: () => void run(actions.showExample),
            resetExample: () => void run(actions.resetExample),
            download: () => actions.download(),
          },
        ).create(kind, startScreen),
    };

    const actions: Actions = new AppActions(
      {
        current: () => this.#current,
        close: () => this.#close(),
        show: (next, startScreen) => this.#show(next, startScreen),
        resume: (last) => this.#show(last, false, true),
      },
      { page, kept: this.#sessionPage.kept, opened, saved: this.#saved, run },
    );
    const input: PageInput = new PageConnection(root, {
      openFile: (file) => void run(() => actions.openFile(file)),
      download: () => actions.download(),
      canDownload: () =>
        this.#current !== undefined && !this.#current.editor.shell.isEmptyStateShown(),
      modelPickerUsed: () => actions.modelPickerUsed(),
    });
    this.#input = input;
    this.ready = run(() => actions.start(options.search ?? ""));
  }

  readonly editor = (): BoardEditor => this.#open().editor;

  readonly shown = (): Session["kind"] => this.#open().kind;

  readonly settled = (): Promise<void> => this.#queue;

  readonly destroy = (): Promise<void> => {
    this.#ending ??= (async () => {
      this.#ended = true;
      // what a person asked for last ends first: it would mount into an element that went
      await this.#queue;
      await this.#close();
      this.#input.dispose();
      this.#page.title = this.#titleBefore;
    })();
    return this.#ending;
  };

  readonly #say = (): void => {
    const current = this.#current;
    if (!current) return;
    const text = this.#refused ? NOT_KEPT : current.state();
    current.editor.shell.setStatus(text === undefined ? null : { severity: "warning", text });
  };

  readonly #saved = (taken: boolean): void => {
    if (taken || this.#refused) return;
    this.#refused = true;
    this.#say();
  };

  readonly #run = (task: () => Promise<void>): Promise<void> => {
    this.#queue = this.#queue
      .then(() => (this.#ended ? undefined : task()))
      .catch((error: unknown) => console.error("[board-app]", error));
    return this.#queue;
  };

  readonly #focusBoard = (): void =>
    this.#root.querySelector<HTMLElement>(".react-flow__pane")?.focus({ preventScroll: true });

  async #close(): Promise<void> {
    const session = this.#current;
    this.#current = undefined;
    if (!session) return;
    await session.editor.destroy();
    // An editor may write while it goes (a label that commits on the blur): that write is kept
    // before the files end.
    await session.files.settled().catch(() => undefined);
    session.files.dispose();
  }

  /** The element that had the focus went with the editor before: the new board takes the keys. */
  async #takeFocus(session: Session): Promise<void> {
    const page = this.#page;
    await session.editor.modeler.board.mounted;
    if (this.#current === session && (page.activeElement ?? page.body) === page.body) {
      this.#focusBoard();
    }
  }

  async #show(next: OpenDocument, startScreen = false, resumed = false): Promise<Session> {
    await this.#close();
    // What is kept by now is the view of the document that just closed. Only the document of
    // the last visit comes back to it; any other one is new to the person and starts fitted.
    if (!resumed) this.#opened.forgetState();
    const session =
      next.kind === "example"
        ? await new AppSessions(this.#sessionPage).mountExample()
        : await new AppSessions(this.#sessionPage).mountBoard(next, startScreen);
    await session.editor.ready;
    this.#current = session;
    this.#page.title = session.name === undefined ? APP_NAME : `${session.name} · ${APP_NAME}`;
    this.#say();
    if (!startScreen) void this.#takeFocus(session);
    return session;
  }

  #open(): Session {
    if (!this.#current) throw new Error("board-webapp: no document is open at this moment");
    return this.#current;
  }
}

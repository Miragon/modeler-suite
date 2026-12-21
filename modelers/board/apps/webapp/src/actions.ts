/**
 * What a person asks of the page: a new board, a file from the disk, the example, the example
 * as it was, and the board as a download. Each ends in a toast where the shell's guide asks for
 * one. Nothing asks before it replaces a board: what is replaced is offered back instead.
 */
import { BoardFile } from "./board-file.js";
import { NO_MODELS_TO_ADD } from "./no-repository.js";
import { PageAddress } from "./page-address.js";
import { AppSessions, type BoardDocument, RESET_LABEL, type Session } from "./session.js";
import type { AppStorage, OpenDocument, OpenStorage } from "./storage.js";

const KEPT = `The example repository is kept in this browser. “${RESET_LABEL}” in the menu starts it over.`;
const LOST = "Couldn't restore the board of your last visit. Start a new board or open a file.";
/**
 * What the web app's menu and keys do with the documents.
 */
export class AppActions implements Actions {
  static #withoutRepository(name: string): string {
    return `“${name}” was opened as a single file: the models and pictures of its repository are not shown.`;
  }

  readonly #documents: Documents;
  readonly #on: ActionsPage;

  constructor(documents: Documents, on: ActionsPage) {
    this.#documents = documents;
    this.#on = on;
  }

  /**
   * A board that another document took the place of is offered back, until the first change of
   * what replaced it. A board without an element is nothing a person would miss.
   */
  #offerBack(session: Session, previous: BoardDocument): void {
    const documents = this.#documents;
    const { opened, saved, run } = this.#on;
    if (new BoardFile(previous.text).holdsNothing()) return;
    const undo = async (): Promise<void> => {
      await documents.show({ kind: "board", ...previous });
      saved(AppSessions.keepBoard(opened, previous));
    };
    session.offer(
      session.editor.shell.toast({
        status: "info",
        text: "Board replaced",
        action: { label: "Undo", onSelect: () => void run(undo) },
      }),
    );
  }

  /** Another document in the place of the open one: an open board is kept as text for the offer. */
  async #replace(next: OpenDocument): Promise<Session> {
    const documents = this.#documents;
    const before = documents.current();
    const text = before?.kind === "board" ? before.editor.modeler.exportText() : undefined;
    const session = await documents.show(next);
    if (text !== undefined) this.#offerBack(session, { name: before?.name, text });
    return session;
  }

  readonly start: Actions["start"] = async (search) => {
    const documents = this.#documents;
    const { kept, opened, saved } = this.#on;
    const last = opened.read();
    if (new PageAddress(search).resetRequested()) {
      kept.reset();
      saved(opened.keep({ kind: "example" }));
      const session = await documents.show({ kind: "example" });
      // The address asked for the example where this visit would have opened a board of the
      // person's own. That board is replaced like any other, so it is offered back like one.
      if (last?.kind === "board" && new BoardFile(last.text).textOf().ok) {
        this.#offerBack(session, { name: last.name, text: last.text });
      }
      return;
    }
    if (last !== undefined && (last.kind === "example" || new BoardFile(last.text).textOf().ok)) {
      await documents.resume(last);
      return;
    }
    const session = await documents.show({ kind: "board", text: "" }, true);
    // The kept text stays as it is until the next board is kept, for a rescue by hand.
    if (last !== undefined) session.editor.shell.toast({ status: "danger", text: LOST });
  };

  readonly newBoard: Actions["newBoard"] = async () => {
    const { opened, saved } = this.#on;
    await this.#replace({ kind: "board", text: "" });
    saved(opened.forget());
  };

  readonly showExample: Actions["showExample"] = async () => {
    const documents = this.#documents;
    const { opened, saved } = this.#on;
    const open = documents.current();
    const session = open?.kind === "example" ? open : await this.#replace({ kind: "example" });
    saved(opened.keep({ kind: "example" }));
    session.editor.shell.toast({ status: "info", text: KEPT, durationMs: SENTENCE_MS });
  };

  // The file is read before the open board is touched: one that is no board leaves it.
  readonly openFile: Actions["openFile"] = async (file) => {
    const documents = this.#documents;
    const { opened, saved } = this.#on;
    const read = await file.text().then(
      (text) => new BoardFile(text).textOf(),
      (error: unknown) => {
        console.error("[board-app]", error);
        return { ok: false as const, reason: "the browser could not read it" };
      },
    );
    if (!read.ok) {
      documents.current()?.editor.shell.toast({
        status: "danger",
        text: BoardFile.unreadableFile(file.name, read.reason),
        durationMs: SENTENCE_MS,
      });
      return;
    }
    const document: BoardDocument = { name: file.name, text: read.text };
    const session = await this.#replace({ kind: "board", ...document });
    saved(AppSessions.keepBoard(opened, document));
    if (!new BoardFile(read.text).namesFiles()) return;
    session.editor.shell.toast({
      status: "warning",
      text: AppActions.#withoutRepository(file.name),
      durationMs: SENTENCE_MS,
    });
  };

  // What was kept of the example is offered back like a replaced board.
  readonly resetExample: Actions["resetExample"] = async () => {
    const documents = this.#documents;
    const { kept, saved, run } = this.#on;
    // the open editors first: what one of them writes while it goes belongs to what is reset
    await documents.close();
    const before = kept.snapshot();
    kept.reset();
    const session = await documents.show({ kind: "example" });
    const { shell } = session.editor;
    if (Object.keys(before).length === 0) {
      shell.toast({ status: "info", text: "Example reset" });
      return;
    }
    const undo = async (): Promise<void> => {
      await documents.close();
      saved(kept.restore(before));
      await documents.show({ kind: "example" });
    };
    session.offer(
      shell.toast({
        status: "info",
        text: "Example reset",
        action: { label: "Undo", onSelect: () => void run(undo) },
      }),
    );
  };

  readonly download: Actions["download"] = () => {
    const documents = this.#documents;
    const on = this.#on;
    const session = documents.current();
    if (!session) return;
    const fileName = BoardFile.downloadName(session.name);
    const { shell, modeler } = session.editor;
    try {
      BoardFile.downloadText(on.page, modeler.exportText(), fileName);
      shell.toast({ status: "success", text: `Exported ${fileName}.` });
    } catch (error) {
      console.error("[board-app]", error);
      shell.toast({ status: "danger", text: `Couldn't export ${fileName}. Try again.` });
    }
  };

  // The model picker of a board without a repository offers nothing, and it is the renderer's:
  // the page cannot write into it. So the page says why when a person goes to it.
  readonly modelPickerUsed: Actions["modelPickerUsed"] = () => {
    const documents = this.#documents;
    const session = documents.current();
    if (session?.kind !== "board") return;
    session.editor.shell.toast({
      status: "info",
      text: NO_MODELS_TO_ADD,
      durationMs: SENTENCE_MS,
    });
  };
}

/** A sentence takes longer to read than the shell gives a toast of a few words. */
const SENTENCE_MS = 6000;

/** The documents of the page, as the actions drive them. */
export interface Documents {
  current(): Session | undefined;
  /** ends the open document, with what its editors still write */
  close(): Promise<void>;
  /** closes the open document and mounts this one in its place, fitted */
  show(next: OpenDocument, startScreen?: boolean): Promise<Session>;
  /** mounts the document of the last visit, at the view it was left at where that still shows it */
  resume(last: OpenDocument): Promise<Session>;
}

export interface ActionsPage {
  readonly page: Document;
  readonly kept: AppStorage;
  readonly opened: OpenStorage;
  saved(taken: boolean): void;
  /** one thing after another: an offer's Undo comes while nothing else runs */
  run(task: () => Promise<void>): Promise<void>;
}

export interface Actions {
  /** the document of the last visit, else the start screen over a new board */
  start(search: string): Promise<void>;
  newBoard(): Promise<void>;
  showExample(): Promise<void>;
  openFile(file: File): Promise<void>;
  resetExample(): Promise<void>;
  download(): void;
  modelPickerUsed(): void;
}

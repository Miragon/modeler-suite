import type { DocumentImportContext } from "@miragon/modeler-shell/vscode/webview";
import type { BoardRow } from "./board-row.js";

/** `ModelTextMerge` of `@miragon/modeler-api`: base, the text from outside, the user's draft. */
export type TextMerge = (base: string, external: string, draft: string) => string;

export interface RowDocumentSyncOptions {
  row: BoardRow;
  importText(text: string, context: DocumentImportContext): Promise<boolean>;
  exportText(reconciledText: string): string;
  canWrite(): boolean;
  merge: TextMerge;
  /** Quiet time before a canvas change is written to Notion. */
  debounceMs: number;
  onError(message: string): void;
}

export interface RowDocumentSync {
  readonly pushEdit: () => void;
  readonly ready: Promise<void>;
  readonly imported: () => Promise<void>;
  readonly replaceDocument: (text: string) => void;
  readonly disconnect: () => void;
}

/**
 * Keeps the canvas and the row's `.storm` text in step. `notionText` is the last text known to be
 * in Notion, `canvasText` the text the canvas shows. A snapshot equal to the canvas is the echo of
 * our own write; one that arrives while canvas edits are still unwritten is merged with them
 * three-way, shown, and written back.
 */
export function connectRowDocumentSync(options: RowDocumentSyncOptions): RowDocumentSync {
  let notionText = "";
  let canvasText = "";
  let initialized = false;
  let imports: Promise<void> = Promise.resolve();
  let writeTimer: ReturnType<typeof setTimeout> | undefined;
  /** Texts written to Notion whose snapshot may still come back, oldest first. */
  const ownWrites: string[] = [];
  let resolveReady: () => void = () => undefined;
  const ready = new Promise<void>((resolve) => (resolveReady = resolve));

  function show(text: string): Promise<void> {
    imports = imports
      .then(async () => {
        const first = !initialized;
        try {
          if (await options.importText(text, { first, reconciledText: canvasText })) {
            canvasText = text;
          }
        } finally {
          initialized = true;
          if (first) resolveReady();
        }
      })
      .catch((error: unknown) => console.error("event-storming-notion: import failed", error));
    return imports;
  }

  function scheduleWrite(): void {
    clearTimeout(writeTimer);
    writeTimer = setTimeout(() => {
      const text = canvasText;
      if (text === notionText) return;
      ownWrites.push(text);
      options.row.write(text).then(
        () => (notionText = text),
        (error: unknown) => options.onError(error instanceof Error ? error.message : String(error)),
      );
    }, options.debounceMs);
  }

  function mergedWithDraft(external: string): string {
    try {
      return options.merge(notionText, external, canvasText);
    } catch (error) {
      console.warn(
        "event-storming-notion: the board changed in Notion where it was edited here; Notion's text wins",
        error,
      );
      return external;
    }
  }

  function receive(external: string): void {
    if (!initialized) {
      notionText = external;
      void show(external);
      return;
    }
    const echoIndex = ownWrites.indexOf(external);
    if (external === canvasText || echoIndex !== -1) {
      ownWrites.splice(0, echoIndex + 1);
      notionText = external;
      return;
    }
    const hasUnwrittenEdits = canvasText !== notionText;
    const next = hasUnwrittenEdits ? mergedWithDraft(external) : external;
    notionText = external;
    if (next === canvasText) {
      scheduleWrite();
      return;
    }
    void show(next).then(() => {
      if (canvasText !== notionText) scheduleWrite();
    });
  }

  const stop = options.row.subscribe(receive, options.onError);

  return {
    pushEdit: () => {
      if (!initialized || !options.canWrite()) return;
      const text = options.exportText(canvasText);
      if (text === canvasText) return;
      canvasText = text;
      scheduleWrite();
    },
    ready,
    imported: () => imports,
    replaceDocument: (text) => {
      void show(text).then(scheduleWrite);
    },
    disconnect: () => {
      clearTimeout(writeTimer);
      stop();
    },
  };
}

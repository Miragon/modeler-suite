/** The picture of a board that page exports show, kept as an attachment of the board. */
export const BOARD_PREVIEW_FILE_NAME = "board-preview.png";

/** Where the board's picture is kept. */
export interface BoardPreviewStore {
  upload(png: Blob): Promise<void>;
}

export interface PreviewAfterSavesOptions {
  render(): Promise<Blob>;
  store: BoardPreviewStore;
  /** Quiet time after the last save before the picture is rendered, default 10 s. */
  delayMs?: number | undefined;
}

/**
 * Keeps the board's picture in step with its saves, once they have settled: a picture per save
 * would upload one attachment version for every edit. A failed render or upload only logs, as the
 * picture is for exports and never holds up the board.
 */
export function previewAfterSaves(options: PreviewAfterSavesOptions) {
  const delayMs = options.delayMs ?? 10_000;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let disposed = false;

  async function refresh(): Promise<void> {
    try {
      const png = await options.render();
      if (!disposed) await options.store.upload(png);
    } catch (error) {
      console.warn("event-storming-confluence: the board's picture was not updated", error);
    }
  }

  return {
    saved: (): void => {
      if (disposed) return;
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), delayMs);
    },
    dispose: (): void => {
      disposed = true;
      clearTimeout(timer);
    },
  };
}

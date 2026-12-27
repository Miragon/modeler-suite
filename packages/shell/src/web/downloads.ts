import type { ToastRequest } from "../core/index.js";
import type { ToastHandle } from "../dom/index.js";
import { svgToPng } from "../export/index.js";
import type { DiagramParts } from "./diagram.js";
import type { DownloadNames } from "./titles.js";
import type { PictureKind, TextExport, WebCanvas, WebModelerTexts } from "./types.js";

/** A quick export finishes before this; only a slower one gets the progress toast, so nothing flickers. */
const PROGRESS_TOAST_DELAY_MS = 300;
/** Longer than any export takes: the toast goes when the export ends. */
const PROGRESS_TOAST_DURATION_MS = 60_000;

const PICTURE_ENDINGS: Readonly<Record<PictureKind, string>> = {
  png: ".png",
  "png-transparent": "-transparent@4x.png",
  svg: ".svg",
};

export interface DocumentDownloadsOptions {
  readonly document: Document;
  readonly canvas: WebCanvas;
  readonly diagram: DiagramParts;
  readonly names: DownloadNames;
  readonly texts: WebModelerTexts;
  readonly toast: (request: ToastRequest) => ToastHandle;
  /** The ground of "Export as PNG" (guide §10.7); the 4× variant has none. */
  readonly pictureBackground: string;
  /** Names the console lines: `[<id>-export]`. */
  readonly notationId: string;
}

/** The exports of the menu and of Cmd/Ctrl+S, each confirmed or refused in a toast. */
export class DocumentDownloads {
  readonly #options: DocumentDownloadsOptions;

  constructor(options: DocumentDownloadsOptions) {
    this.#options = options;
  }

  async picture(kind: PictureKind): Promise<void> {
    const progress = this.#progressToast(kind);
    try {
      await this.#savePicture(kind);
    } finally {
      progress.end();
    }
  }

  /** The info toast `texts.exportingPicture` gives, shown while a slow export runs. */
  #progressToast(kind: PictureKind): { end(): void } {
    const text = this.#options.texts.exportingPicture?.(kind);
    if (text === undefined) return { end() {} };
    let shown: ToastHandle | undefined;
    const timer = setTimeout(() => {
      shown = this.#options.toast({
        status: "info",
        text,
        durationMs: PROGRESS_TOAST_DURATION_MS,
      });
    }, PROGRESS_TOAST_DELAY_MS);
    return {
      end() {
        clearTimeout(timer);
        shown?.dismiss();
      },
    };
  }

  async #savePicture(kind: PictureKind): Promise<void> {
    const { canvas, diagram, texts, toast } = this.#options;
    const fileName = this.#fileName(PICTURE_ENDINGS[kind]);
    try {
      const svg = await diagram.withoutSelection(() => canvas.exportSvg());
      if (kind === "svg") {
        this.#save(new Blob([svg], { type: "image/svg+xml" }), fileName);
        toast({ status: "success", text: texts.exported(fileName) });
        return;
      }
      let fontFallback = false;
      const png = await svgToPng(svg, {
        ...(kind === "png-transparent"
          ? { background: "transparent", scale: 4 }
          : { background: this.#options.pictureBackground }),
        onFontFallback: () => {
          fontFallback = true;
        },
      });
      this.#save(png, fileName);
      toast(
        fontFallback
          ? { status: "warning", text: texts.exportedInSystemFont(fileName) }
          : { status: "success", text: texts.exported(fileName) },
      );
    } catch (error) {
      console.error(`[${this.#options.notationId}-export]`, error);
      toast({ status: "danger", text: texts.pictureNotExported(kind) });
    }
  }

  text(format: TextExport): void {
    const { texts, toast } = this.#options;
    const fileName = this.#fileName(format.suffix);
    try {
      this.#save(new Blob([format.text()], { type: format.mimeType }), fileName);
      toast({ status: "success", text: texts.exported(fileName) });
    } catch (error) {
      console.error(`[${this.#options.notationId}-export]`, error);
      toast({ status: "danger", text: texts.textNotExported(fileName) });
    }
  }

  #fileName(ending: string): string {
    const { canvas, names } = this.#options;
    return canvas.downloadName?.(ending) ?? names.of(canvas.title(), ending);
  }

  #save(blob: Blob, fileName: string): void {
    DocumentDownloads.#download(this.#options.document, blob, fileName);
  }

  static #download(document: Document, blob: Blob, fileName: string): void {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(url);
  }
}

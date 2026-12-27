import { patchDSL } from "@miragon/wardley-dsl";
import type { WardleyMap } from "@miragon/wardley-schema-model";

/** Runs before the app's own `import.done` listeners (URL sync, chrome), which read the text. */
const BEFORE_APP_LISTENERS = 2000;

export interface SourceTextViewer {
  on<T>(event: string, callback: (event: T) => void, priority?: number): void;
  exportMap(): WardleyMap;
  exportDSL(): string;
}

/**
 * The map as OWM text, written back into the text it was last read from (opened file, pasted or
 * applied text, link, example), so comments, blank lines and statement order survive every edit
 * — in the text panel, the download, the share link and the URL. A map that did not come from
 * text (a JSON file, a new map) is written canonically until text is read again.
 */
export class SourceText {
  readonly #viewer: SourceTextViewer;
  #parsedText: string | undefined;
  #source: { text: string; map: WardleyMap } | undefined;

  constructor(viewer: SourceTextViewer) {
    this.#viewer = viewer;
    viewer.on<{ text: string }>(
      "import.parse.start",
      (event) => {
        this.#parsedText = event.text;
      },
      BEFORE_APP_LISTENERS,
    );
    viewer.on(
      "import.done",
      () => {
        this.#source =
          this.#parsedText === undefined
            ? undefined
            : { text: this.#parsedText, map: viewer.exportMap() };
        this.#parsedText = undefined;
      },
      BEFORE_APP_LISTENERS,
    );
  }

  text(): string {
    if (!this.#source) return this.#viewer.exportDSL();
    const map = this.#viewer.exportMap();
    // The modeler keeps the ids of its last import; `previous` pairs them with the re-read text.
    const text = patchDSL(this.#source.text, map, { previous: this.#source.map });
    this.#source = { text, map };
    return text;
  }
}

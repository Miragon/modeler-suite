/** Opening Wardley maps (.wmap / .owm / .json): the shell downloads, the link shares a map. */
import { loadMap, type WardleyMap } from "@miragon/wardley-schema-model";
import { parseDSLWithDiagnostics } from "@miragon/wardley-dsl";
import { MapFileError } from "./map-file.js";

type MapFormat = "json" | "dsl" | "image";

const IMAGE_FILE_MESSAGE =
  "Pictures don’t contain the map source. Open a .wmap, .owm or .json file instead.";

/** A file read and checked, ready to import: OWM text, or a validated map from JSON. */
export type MapFile =
  | { readonly kind: "dsl"; readonly text: string }
  | { readonly kind: "json"; readonly map: WardleyMap };

/** Reads a picked or dropped file as a map. */
export class MapFileReader {
  readonly #file: File;

  constructor(file: File) {
    this.#file = file;
  }

  /**
   * Reads the file as a map without touching the canvas, so a file that is no map leaves the open map
   * and its view alone. The format comes from the content, not the extension. Throws a MapFileError
   * (user-facing message) for pictures and for text that holds no map at all; JSON syntax and schema
   * errors are thrown as they are (the caller logs them).
   */
  async read(): Promise<MapFile> {
    const file = this.#file;
    const text = await file.text();
    const format = MapFileReader.sniffMapFormat(file.name, text);
    if (format === "image") throw new MapFileError(IMAGE_FILE_MESSAGE);
    if (format === "json") return { kind: "json", map: loadMap(JSON.parse(text)) };
    const { map, diagnostics } = parseDSLWithDiagnostics(text);
    if (!map.elements.length && !map.edges.length && diagnostics.length) {
      throw new MapFileError(MapFileReader.#notAMapMessage(file.name));
    }
    return { kind: "dsl", text };
  }

  /**
   * Decides how to read a dropped or opened file. The content wins over the extension: a DSL file
   * saved as .json (or JSON saved as .wmap) still opens. Pictures are recognised to explain that the
   * map source is not embedded in them.
   */
  static sniffMapFormat(fileName: string, text: string): MapFormat {
    const name = fileName.toLowerCase();
    const start = text.trimStart();
    if (name.endsWith(".png") || name.endsWith(".svg") || start.startsWith("\u0089PNG")) {
      return "image";
    }
    if (/^<(\?xml|svg)\b/i.test(start)) return "image";
    return start.startsWith("{") ? "json" : "dsl";
  }

  /**
   * Turns whatever an import threw into one sentence for a toast. Raw parser and schema dumps (JSON
   * syntax errors, Zod issue lists) never reach the user; they go to the console instead.
   */
  static importErrorMessage(error: unknown, fileName?: string): string {
    if (error instanceof MapFileError) return error.message;
    return MapFileReader.#notAMapMessage(fileName);
  }

  /** "Could not open “x.json”. Check that it contains a Wardley map (.wmap, .owm or .json)." */
  static #notAMapMessage(fileName?: string): string {
    const subject = fileName ? `“${fileName}”` : "the file";
    return `Could not open ${subject}. Check that it contains a Wardley map (.wmap, .owm or .json).`;
  }
}

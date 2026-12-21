import { COLORS, Modeler, type ImportWarning } from "@miragon/event-storming-renderer";
import { loadBoard } from "@miragon/event-storming-schema-model";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebDocumentLoad,
  WebFinding,
} from "@miragon/modeler-shell/web";

/** Guide §10.7: the ground of "Export as PNG" is `hell['--cd-ui-grund']`; a unit test pins it. */
export const PICTURE_BACKGROUND = COLORS.paper;

/** The renderer writes a parser finding as `Line 12: <message>`; the row shows the line apart. */
const LINE_PREFIX = /^Line \d+: /;

interface DiagramElement {
  readonly parent?: unknown;
  readonly waypoints?: unknown;
}

/** An Event Storming board on the renderer's `Modeler`, as the shell's web app drives it. */
export class BoardCanvas implements WebCanvas {
  readonly #modeler: Modeler;

  constructor(chrome: WebCanvasChrome) {
    this.#modeler = new Modeler({
      width: "100%",
      height: "100%",
      additionalModules: [shellModule],
      // Where Enter or Space on a creating palette entry places the sticky (guide §5.5).
      freeArea: { insets: () => chrome.fitInsets() },
    });
  }

  get container(): HTMLElement {
    return this.#modeler.container;
  }

  get diagram(): Modeler {
    return this.#modeler;
  }

  contentBounds(): Bounds | undefined {
    return this.#modeler.contentBounds();
  }

  /** A cheap test only: the chrome asks on every content change. */
  isEmpty(): boolean {
    return !this.#modeler
      .get<{ getAll(): DiagramElement[] }>("elementRegistry")
      .getAll()
      .some((element) => element.parent && !element.waypoints);
  }

  /** No stickies, drawings or arrows: the title and the level alone do not count. */
  isBlank(): boolean {
    const board = this.#modeler.exportMap();
    return board.elements.length === 0 && board.edges.length === 0;
  }

  title(): string | undefined {
    return this.#modeler.exportMap().config.title;
  }

  async importText(text: string): Promise<WebFinding[]> {
    return BoardCanvas.findings((await this.#modeler.importDSL(text)).warnings);
  }

  exportText(): string {
    return this.#modeler.exportDSL();
  }

  async exportSvg(): Promise<string> {
    return (await this.#modeler.saveSVG()).svg;
  }

  /** A `.json` file is a board checked before the import; any other text is board text. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    const name = file.name.toLowerCase();
    if (name.endsWith(".png") || name.endsWith(".svg") || file.type.startsWith("image/")) {
      throw new Error("Images cannot be opened as boards: open a .storm or .json file.");
    }
    const text = await file.text();
    if (!name.endsWith(".json")) return () => this.importText(text);
    const board = loadBoard(JSON.parse(text));
    return async () => BoardCanvas.findings((await this.#modeler.importMap(board)).warnings);
  }

  destroy(): void {
    this.#modeler.destroy();
  }

  /** The renderer's import warnings as the rows of the problems list. */
  static findings(warnings: readonly ImportWarning[]): WebFinding[] {
    return warnings.map((warning) => ({
      message:
        warning.line === undefined ? warning.message : warning.message.replace(LINE_PREFIX, ""),
      line: warning.line,
      text: warning.source,
      elementId: warning.elementId,
    }));
  }
}

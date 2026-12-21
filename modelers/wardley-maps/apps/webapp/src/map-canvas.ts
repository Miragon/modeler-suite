import {
  COLORS,
  createCollaborativeModeler,
  isWardleyShape,
  type CollaborativeWardleyModeler,
  type ImportWarning,
  type Modeler,
  type WardleyExplore,
} from "@miragon/wardley-renderer";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebDocumentLoad,
  WebFinding,
} from "@miragon/modeler-shell/web";
import { MapFileReader } from "./io.js";
import { PLACEHOLDER_TITLES } from "./map-file.js";
import { SourceText } from "./source-text.js";

/**
 * A map has a plot, so its PNG lies on the plot role of the tokens (guide §10.7), not on
 * `COLORS.paper`. The renderer's plot background is that role, pinned to `--cd-ui-plot` by its
 * `theme.sync.test.ts`.
 */
export const PICTURE_BACKGROUND = COLORS.plotBackground;

const PLACEHOLDERS: ReadonlySet<string> = new Set(
  PLACEHOLDER_TITLES.map((title) => title.toLowerCase()),
);

interface WarningLike {
  readonly message: string;
  readonly line?: number;
  readonly source?: string;
}

interface WarningRow {
  readonly line?: number;
  readonly message: string;
  readonly source?: string;
}

export interface MapCanvasOptions {
  /** A relative link on the map: the web app knows no folder to follow it into. */
  openRelativeLink(address: string): void;
}

/** A Wardley map on the renderer's collaborative modeler, as the shell's web app drives it. */
export class MapCanvas implements WebCanvas {
  /** The contract's modeler: the web app keeps the canvas's own undo and redo keys. */
  readonly collaborative: CollaborativeWardleyModeler;
  readonly modeler: Modeler;
  readonly #explore: WardleyExplore;
  /** The map as OWM text, written back into the text it was last read from. */
  readonly #sourceText: SourceText;

  constructor(chrome: WebCanvasChrome, options: MapCanvasOptions) {
    this.collaborative = createCollaborativeModeler({
      additionalModules: [shellModule],
      // Where Enter or Space on a creating palette entry places the element (guide §5.5), where
      // the import fits the plot and where panning keeps it.
      freeArea: { insets: () => chrome.fitInsets() },
      openRelativeLink: (address) => options.openRelativeLink(address),
    });
    this.modeler = this.collaborative.diagram as Modeler;
    this.#explore = this.modeler.get<WardleyExplore>("wardleyExplore");
    this.#sourceText = new SourceText(this.modeler);
  }

  get container(): HTMLElement {
    return this.modeler.container;
  }

  get diagram(): Modeler {
    return this.modeler;
  }

  /** Always holds the plot, so a new map fits its plot (guide §5.9). */
  contentBounds(): Bounds | undefined {
    return this.collaborative.contentBounds();
  }

  /** The bounds tell no empty map: empty means no element. A cheap test only. */
  isEmpty(): boolean {
    return !this.modeler
      .get<{ getAll(): unknown[] }>("elementRegistry")
      .getAll()
      .some(isWardleyShape);
  }

  /** No element or link, and no axis, size or title of its own worth keeping. */
  isBlank(): boolean {
    const { config, elements, edges } = this.modeler.exportMap();
    return (
      elements.length === 0 &&
      edges.length === 0 &&
      !config.evolutionLabels &&
      !config.yAxisLabel &&
      !config.size &&
      MapCanvas.isDefaultTitle(config.title)
    );
  }

  title(): string | undefined {
    return this.modeler.exportMap().config.title;
  }

  async importText(text: string): Promise<WebFinding[]> {
    this.#leaveExplore();
    return MapCanvas.mapFindings((await this.modeler.importDSL(text)).warnings);
  }

  exportText(): string {
    return this.#sourceText.text();
  }

  /** saveSVG leaves selection and hover state out. */
  async exportSvg(): Promise<string> {
    return (await this.modeler.saveSVG()).svg;
  }

  /** Reads the file before the canvas is touched, so a file that is no map keeps map and view. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    const mapFile = await new MapFileReader(file).read();
    if (mapFile.kind === "dsl") return () => this.importText(mapFile.text);
    return async () => {
      this.#leaveExplore();
      return MapCanvas.mapFindings((await this.modeler.importMap(mapFile.map)).warnings);
    };
  }

  /** A name being typed belongs in the file and its name. */
  commitPendingEdits(): void {
    this.modeler.commitPendingEdits();
  }

  /** Exploring changes nothing to take back, and must not bring back a replaced map either. */
  keepsUndoKey(): boolean {
    return this.#explore.isActive();
  }

  destroy(): void {
    this.collaborative.destroy();
  }

  /** Another map: what was revealed of this one means nothing there. */
  #leaveExplore(): void {
    this.#explore.exit();
  }

  /**
   * Import warnings as rows of the problems list (guide §5.10): the message, its line and source
   * below it. No row selects an element: the only finding naming one is an edge with a missing
   * endpoint, which the map never draws.
   */
  static mapFindings(warnings: readonly ImportWarning[]): WebFinding[] {
    return warnings.map((warning) => {
      const row = MapCanvas.describeWarning(warning);
      return { message: row.message, line: row.line, text: row.source };
    });
  }

  static isDefaultTitle(title: string | undefined): boolean {
    return !title?.trim() || PLACEHOLDERS.has(title.trim().toLowerCase());
  }

  /**
   * Splits an import warning into line, message and source for a list row. DSL findings arrive
   * pre-formatted as `Line N: message ("source")`; the structured fields let us undo that.
   */
  static describeWarning(warning: WarningLike): WarningRow {
    if (warning.line === undefined) return { message: warning.message };
    // Cut the exact source suffix: a message may itself quote text in parentheses.
    const sourceSuffix = warning.source === undefined ? undefined : ` ("${warning.source}")`;
    let message = warning.message.replace(/^Line \d+:\s*/, "");
    if (sourceSuffix && message.endsWith(sourceSuffix)) {
      message = message.slice(0, -sourceSuffix.length);
    }
    message = message.trim();
    return {
      line: warning.line,
      message: message || warning.message,
      ...(warning.source !== undefined ? { source: warning.source } : {}),
    };
  }

  /**
   * A relative link names a file beside the map, but the web app reads a picked or dropped file or a
   * share link, so it knows no folder to look in.
   */
  static relativeLinkMessage(address: string): string {
    return `Couldn't open “${address}”. The web app can't follow links to other map files. Use Open… to pick the file.`;
  }
}

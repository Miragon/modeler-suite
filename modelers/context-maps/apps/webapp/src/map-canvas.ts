import {
  MIRAGON,
  Modeler,
  createTitleDialog,
  isCmElement,
  type CmImporter,
  type ImportWarning,
  type TitleDialog,
  type TitleDialogChrome,
} from "@miragon/context-maps-renderer";
import { parseCml } from "@miragon/context-maps-cml";
import {
  ContextMap,
  parseDocument,
  parseDocumentText,
  type CmDocument,
} from "@miragon/context-maps-schema-model";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebDocumentLoad,
  WebFinding,
} from "@miragon/modeler-shell/web";
import { MapFindings } from "./map-findings.js";

/** `hell['--cd-ui-grund']`: a picture is light in every mode (guide §10.7); `theme.sync` pins it. */
export const PICTURE_BACKGROUND = MIRAGON.grau;

/** Context Mapper's files, which "Import…" and the drop zone take. */
export const CML_SUFFIX = ".cml";

interface DiagramElement {
  readonly id: string;
}

/** A context map on the renderer's `Modeler`, as the shell's web app drives it. */
export class MapCanvas implements WebCanvas {
  readonly modeler: Modeler;
  #titleDialog: TitleDialog | undefined;

  constructor(chrome: WebCanvasChrome) {
    this.modeler = new Modeler({
      width: "100%",
      height: "100%",
      additionalModules: [shellModule],
      // Where Enter or Space on a palette entry places the new context (guide §5.5).
      freeArea: { insets: () => chrome.fitInsets() },
    });
  }

  get container(): HTMLElement {
    return this.modeler.container;
  }

  get diagram(): Modeler {
    return this.modeler;
  }

  contentBounds(): Bounds | undefined {
    return this.modeler.contentBounds();
  }

  /** A cheap test only: the chrome asks on every content change. */
  isEmpty(): boolean {
    return !this.modeler
      .get<{ getAll(): DiagramElement[] }>("elementRegistry")
      .getAll()
      .some(isCmElement);
  }

  /** No contexts and no relationships: the title alone does not count. */
  isBlank(): boolean {
    return ContextMap.of(this.modeler.exportDocument()).isEmpty();
  }

  title(): string | undefined {
    return this.modeler.getMeta()?.title;
  }

  async importText(text: string): Promise<WebFinding[]> {
    return MapCanvas.#importFindings(this.modeler.importText(text).warnings);
  }

  exportText(): string {
    return this.modeler.exportText();
  }

  async exportSvg(): Promise<string> {
    return this.modeler.saveSVG().svg;
  }

  /** A map file, or Context Mapper's CML, read and checked before the canvas is touched. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    const text = await file.text();
    let document: CmDocument;
    let notes: WebFinding[] = [];
    if (file.name.toLowerCase().endsWith(CML_SUFFIX)) {
      ({ document, notes } = MapCanvas.#cmlMap(text, file.name));
    } else {
      const parsed = parseDocumentText(text);
      if (!parsed.ok) throw new Error(parsed.error);
      document = parsed.document;
    }
    this.modeler.get<CmImporter>("cmImporter").assertImportable(document);
    return async () => [
      ...notes,
      ...MapCanvas.#importFindings(this.modeler.importDocument(document).warnings),
    ];
  }

  /** "Map title…": the Model group's dialog, made on its first use. */
  openTitleDialog(chrome: TitleDialogChrome): void {
    this.#titleDialog ??= createTitleDialog(chrome, {
      title: () => this.title() ?? "",
      setTitle: (title) => this.modeler.setMeta({ title }),
    });
    this.#titleDialog.open();
  }

  destroy(): void {
    this.#titleDialog?.destroy();
    this.modeler.destroy();
  }

  /** The renderer's import warnings (a relationship it cannot draw) as rows of the problems list. */
  static #importFindings(warnings: readonly ImportWarning[]): WebFinding[] {
    return warnings.map(({ message, elementId }) => ({ message, elementId }));
  }

  /** A `.cml` file as a map, with the statements the reader skipped; throws when it holds none. */
  static #cmlMap(text: string, fileName: string): { document: CmDocument; notes: WebFinding[] } {
    const { document, diagnostics } = parseCml(text);
    const failure = diagnostics.find((diagnostic) => diagnostic.severity === "error");
    if (failure) throw new Error(failure.message);
    const parsed = parseDocument(document);
    if (!parsed.ok) throw new Error(parsed.error);
    const skipped = diagnostics.map((diagnostic) => diagnostic.message);
    return { document: parsed.document, notes: MapFindings.importNotes(fileName, skipped) };
  }
}

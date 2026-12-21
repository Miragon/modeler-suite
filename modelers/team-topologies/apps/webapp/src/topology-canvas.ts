import { Modeler, isTtElement, type ImportWarning } from "@miragon/team-topologies-renderer";
import { Topology, type TtDocument } from "@miragon/team-topologies-schema-model";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type {
  WebCanvas,
  WebCanvasChrome,
  WebDocumentLoad,
  WebFinding,
} from "@miragon/modeler-shell/web";
import { FileName } from "./io/file-name";
import { TopologyFile, TopologyFileError } from "./io/json";

interface ElementRegistryLike {
  getAll(): unknown[];
  get(id: string): unknown;
}

/** The diagram as the shell's web app drives it: its text is compact JSON, its file the pretty one. */
export class TopologyCanvas implements WebCanvas {
  readonly modeler: Modeler;

  /** `onDocumentShown` runs when an import begins, after the canvas accepted the document. */
  constructor(chrome: WebCanvasChrome, onDocumentShown: () => void) {
    this.modeler = new Modeler({
      height: "100%",
      additionalModules: [shellModule],
      // Keyboard creation places into the centre of the free area; the context pad keeps inside it.
      freeArea: { insets: () => chrome.fitInsets() },
    });
    this.modeler.on("import.parse.start", () => onDocumentShown());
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
    return !this.#registry().getAll().some(isTtElement);
  }

  isBlank(): boolean {
    return Topology.of(this.modeler.exportDocument()).isEmpty();
  }

  title(): string {
    return this.modeler.getMeta()?.title ?? "";
  }

  /** The title as Team Topologies writes it into a file name, else "team-topology". */
  downloadName(ending: string): string {
    return `${new FileName(this.title()).stem()}${ending}`;
  }

  async importText(text: string): Promise<readonly WebFinding[]> {
    return this.#import(Topology.parse(text).document);
  }

  exportText(): string {
    return Topology.of(this.modeler.exportDocument()).text(false);
  }

  fileText(): string {
    return Topology.of(this.modeler.exportDocument()).text();
  }

  async exportSvg(): Promise<string> {
    return this.modeler.saveSVG().svg;
  }

  /** A `.tt` or `.json` file that holds a Team Topologies diagram, read before the canvas changes. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    const topologyFile = new TopologyFile(file);
    if (!topologyFile.hasAcceptedName()) {
      throw new TopologyFileError("not-accepted", `"${file.name}" is no .tt or .json file.`);
    }
    const result = await topologyFile.read();
    if (!result.ok) {
      console.warn(`[tt-modeler] Could not open "${file.name}":`, result.detail);
      throw new TopologyFileError(result.reason, result.detail);
    }
    return async () => this.#import(result.document);
  }

  destroy(): void {
    this.modeler.destroy();
  }

  #registry(): ElementRegistryLike {
    return this.modeler.get<ElementRegistryLike>("elementRegistry");
  }

  #import(document: TtDocument): WebFinding[] {
    const { warnings } = this.modeler.importDocument(document, { fit: false });
    return TopologyCanvas.findingsOf(warnings, (elementId) => {
      const element: unknown = this.#registry().get(elementId);
      return isTtElement(element) ? element.ttLabel : undefined;
    });
  }

  /** Rows of the problems list (guide §5.10) that name and select their element. */
  static findingsOf(
    warnings: readonly ImportWarning[],
    labelOf: (elementId: string) => string | undefined,
  ): WebFinding[] {
    return warnings.map(({ message, elementId }) => {
      const label = elementId === undefined ? undefined : labelOf(elementId)?.trim();
      return {
        message,
        ...(elementId === undefined ? {} : { elementId }),
        ...(label ? { location: `“${label}”` } : {}),
      };
    });
  }
}

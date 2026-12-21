import {
  COLORS,
  createCollaborativeModeler,
  type CollaborativeValueChainModeler,
  type Modeler,
  type VcBounds,
} from "@miragon/value-chain-renderer";
import { documentFromText } from "@miragon/value-chain-schema-model";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type { WebCanvas, WebCanvasChrome, WebDocumentLoad } from "@miragon/modeler-shell/web";

/** Guide §10.7: the ground of "Export as PNG" is the surround. */
export const PICTURE_BACKGROUND = COLORS.surround;

interface SelectionLike {
  get(): unknown[];
  select(elements: unknown[] | null): void;
}

/** A value chain diagram on the renderer's collaborative modeler, as the shell's web app drives it. */
export class DiagramCanvas implements WebCanvas {
  /** The contract's modeler: the web app keeps the canvas's own undo and redo keys. */
  readonly collaborative: CollaborativeValueChainModeler;

  constructor(chrome: WebCanvasChrome) {
    this.collaborative = createCollaborativeModeler({
      additionalModules: [shellModule],
      freeArea: { insets: () => chrome.fitInsets() },
      fitOnImport: false,
    });
  }

  get container(): HTMLElement {
    return this.collaborative.diagram.container;
  }

  get diagram(): Modeler {
    return this.collaborative.diagram as Modeler;
  }

  contentBounds(): Bounds | undefined {
    return this.collaborative.contentBounds();
  }

  /** A cheap test only: the chrome asks on every content change. */
  isEmpty(): boolean {
    return this.diagram.get<VcBounds>("vcBounds").isEmpty();
  }

  isBlank(): boolean {
    return this.isEmpty();
  }

  title(): string | undefined {
    return this.diagram.exportDocument().meta.name;
  }

  async importText(text: string): Promise<[]> {
    await this.collaborative.importText(text);
    return [];
  }

  exportText(): string {
    return this.collaborative.exportText();
  }

  /** The picture shows the diagram, not the selection outlines; the selection comes back afterwards. */
  async exportSvg(): Promise<string> {
    const selection = this.diagram.get<SelectionLike>("selection");
    const selected = selection.get();
    selection.select(null);
    try {
      return this.diagram.saveSVG().svg;
    } finally {
      if (selected.length > 0) selection.select(selected);
    }
  }

  /** Reads the file before the canvas is touched, so a file that is no diagram leaves it as it was. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    const text = await file.text();
    documentFromText(text);
    return () => this.importText(text);
  }

  destroy(): void {
    this.collaborative.destroy();
  }
}

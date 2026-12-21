import {
  COLORS,
  createCollaborativeModeler,
  type CollaborativeDiagram,
} from '@miragon/__NOTATION__-renderer';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';
import type { Bounds } from '@miragon/modeler-shell/core';
import { shellModule } from '@miragon/modeler-shell/diagram-js';
import type { WebCanvas, WebCanvasChrome, WebFinding } from '@miragon/modeler-shell/web';

/** Guide §10.7: the ground of "Export as PNG". */
export const PICTURE_BACKGROUND = COLORS.paper;

/**
 * A __DISPLAY_NAME__ diagram on the contract factory every host uses, as the shell's web app drives
 * it. The web app keeps the canvas's undo keys; the shell's viewport fits after every import, so
 * the renderer does not.
 */
export class DiagramCanvas implements WebCanvas {
  readonly modeler: CollaborativeDiagram;

  constructor(chrome: WebCanvasChrome) {
    this.modeler = createCollaborativeModeler({
      additionalModules: [shellModule],
      fitOnImport: false,
      // Where Enter or Space on a creating palette entry places the node (guide §5.5).
      freeArea: { insets: () => chrome.fitInsets() },
    });
  }

  get container(): HTMLElement {
    return this.modeler.diagram.container;
  }

  get diagram(): CollaborativeDiagram['diagram'] {
    return this.modeler.diagram;
  }

  contentBounds(): Bounds | undefined {
    return this.modeler.contentBounds();
  }

  /** No node: the empty-file hint shows. A cheap test, the chrome asks on every change. */
  isEmpty(): boolean {
    return this.modeler.elements.list().length === 0;
  }

  /** No node and no kept line: the title alone is no document worth an undo offer. */
  isBlank(): boolean {
    const { nodes, passthrough } = this.modeler.diagram.exportDocument();
    return nodes.length === 0 && passthrough.length === 0;
  }

  title(): string | undefined {
    return this.modeler.diagram.exportDocument().title;
  }

  /** The lines the parser kept without reading them, as rows of the problems list. */
  async importText(text: string): Promise<WebFinding[]> {
    await this.modeler.importText(text);
    const lines = text.split(/\r\n|\n|\r/);
    return diagramNotation.findings(text).map(({ severity, message, line }) => ({
      severity,
      message,
      line,
      text: lines[line - 1]?.trim(),
    }));
  }

  exportText(): string {
    return this.modeler.exportText();
  }

  async exportSvg(): Promise<string> {
    return this.modeler.diagram.saveSVG().svg;
  }

  destroy(): void {
    this.modeler.destroy();
  }
}

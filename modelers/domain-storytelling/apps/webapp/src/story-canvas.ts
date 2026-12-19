import {
  EXPORT_BACKGROUND,
  createCollaborativeModeler,
  type CollaborativeDomainStoryModeler,
} from "@miragon/domain-storytelling-renderer";
import type { Bounds } from "@miragon/modeler-shell/core";
import { shellModule } from "@miragon/modeler-shell/diagram-js";
import type { WebCanvas, WebCanvasChrome, WebDocumentLoad } from "@miragon/modeler-shell/web";
import { StoryText } from "./story-text.js";

/** Guide §10.7: the ground of "Export as PNG" is the surround. */
export const PICTURE_BACKGROUND = EXPORT_BACKGROUND;

/** A domain story on egon-core's collaborative modeler, as the shell's web app drives it. */
export class StoryCanvas implements WebCanvas {
  /** The contract's modeler: the web app keeps the canvas's own undo and redo keys. */
  readonly collaborative: CollaborativeDomainStoryModeler;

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

  get diagram(): CollaborativeDomainStoryModeler["diagram"] {
    return this.collaborative.diagram;
  }

  contentBounds(): Bounds | undefined {
    return this.collaborative.contentBounds();
  }

  isBlank(): boolean {
    return this.contentBounds() === undefined && !this.title();
  }

  title(): string | undefined {
    return new StoryText(this.exportText()).title();
  }

  async importText(text: string): Promise<[]> {
    await this.collaborative.importText(text);
    return [];
  }

  exportText(): string {
    return this.collaborative.exportText();
  }

  /**
   * egon-core's picture leaves out the selection, the editing overlays and a running replay by
   * itself, and carries the story (egon.io's convention), so egon.io opens the SVG again.
   */
  async exportSvg(): Promise<string> {
    return (await this.collaborative.extensions.exportSVG()).svg;
  }

  /** Reads the file before the canvas is touched, so a file that is no story leaves it as it was. */
  async readFile(file: File): Promise<WebDocumentLoad> {
    const text = await file.text();
    if (!new StoryText(text).opens()) throw new Error(`${file.name} holds no domain story`);
    return () => this.importText(text);
  }

  destroy(): void {
    this.collaborative.destroy();
  }
}

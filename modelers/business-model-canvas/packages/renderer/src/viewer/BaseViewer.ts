import Diagram from "diagram-js/lib/Diagram";
import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { EventBusEventCallback } from "diagram-js/lib/core/EventBus";
import type { ModuleDeclaration } from "didi";
import type { CollaborativeModelerOptions } from "@miragon/modeler-api";
import { CssLength } from "@miragon/modeler-diagram-js";
import { describeDiagnostic, readText, serializeText } from "@miragon/business-model-canvas-dsl";
import { validateDocument, type CanvasDocument } from "@miragon/business-model-canvas-schema-model";
import type { Gestures } from "../gestures/index.js";
import type { ContentBounds } from "../io/index.js";
import type { Exporter } from "../io/index.js";
import type { Importer } from "../io/index.js";
import { SvgExport } from "../io/index.js";
import type { LabelEditing } from "../label-editing/index.js";

/** The contract's factory options (`freeArea`, `fitOnImport`, `undoRedoKeys`) plus the engine's. */
export interface DiagramOptions extends CollaborativeModelerOptions {
  /** Host element; without one a detached `<div>` is created (attach it with `attachTo`). */
  container?: HTMLElement | undefined;
  width?: number | string | undefined;
  height?: number | string | undefined;
  /** Appended to the renderer's own modules (a host's chrome module: the shell's `shellModule`). */
  additionalModules?: ModuleDeclaration[] | undefined;
}

export interface ImportOutcome {
  /** Non-fatal findings, such as an unknown colour or a root field that names no block. */
  warnings: string[];
}

interface CommandStackLike {
  clear(emit?: boolean): void;
}

/** CSS class of the renderer's own root; its stylesheet scopes every rule below it. */
const CONTAINER_CLASS = "business-model-canvas-container";

/**
 * Lifecycle shared by Viewer, NavigatedViewer and Modeler. The diagram is created lazily on the
 * first `get`, so a host can mount the chrome module (`additionalModules`) first.
 */
export abstract class BaseViewer {
  protected abstract modules(): ModuleDeclaration[];

  private diagram: Diagram | undefined;
  readonly container: HTMLElement;

  constructor(private readonly options: DiagramOptions = {}) {
    this.container = options.container ?? document.createElement("div");
    this.container.classList.add(CONTAINER_CLASS);
    this.container.style.width = CssLength.of(options.width ?? "100%");
    this.container.style.height = CssLength.of(options.height ?? "100%");
  }

  get<T>(name: string): T {
    return this.ensureDiagram().get<T>(name);
  }

  getOptional<T>(name: string): T | undefined {
    return (this.ensureDiagram().get<T>(name, false) as T | null) ?? undefined;
  }

  on<T = unknown>(event: string, callback: EventBusEventCallback<T>, priority = 1000): void {
    this.get<EventBus>("eventBus").on(event, priority, callback as EventBusEventCallback<unknown>);
  }

  off<T = unknown>(event: string, callback: EventBusEventCallback<T>): void {
    this.get<EventBus>("eventBus").off(event, callback as EventBusEventCallback<unknown>);
  }

  /**
   * Parses, validates, then renders: a text that is no document rejects before the canvas is
   * touched (L7). Silent (L1): no `commandStack.changed`, an open label edit goes without
   * committing, and an accepted text ends a running gesture as Escape does, but not a drop being
   * applied; a rejected one leaves it running. Called from a selection listener at a drag's
   * start it breaks diagram-js's drag, so a host imports through the contract's `importText`, which
   * waits for the user's action.
   */
  importText(text: string): ImportOutcome {
    const { document, diagnostics } = readText(text);
    this.importDocument(document);
    return { warnings: diagnostics.map(describeDiagnostic) };
  }

  /** The canonical text of the canvas (L2), total after every successful import (L6). */
  exportText(): string {
    return serializeText(this.exportDocument());
  }

  importDocument(document: CanvasDocument): void {
    const valid = validateDocument(document);
    this.getOptional<Gestures>("gestures")?.cancel();
    const labelEditing = this.getOptional<LabelEditing>("labelEditing");
    labelEditing?.suspend();
    const previous = this.exportDocument();
    try {
      this.render(valid);
    } catch (error) {
      this.render(previous);
      throw error;
    } finally {
      // Also after a failed render, or the edit would come back on a later import.
      labelEditing?.resumeAfterImport();
    }
  }

  exportDocument(): CanvasDocument {
    return this.get<Exporter>("exporter").export();
  }

  saveSVG(): { svg: string } {
    return new SvgExport(
      this.get<Canvas>("canvas"),
      this.get<ContentBounds>("contentBounds"),
    ).save();
  }

  attachTo(host: HTMLElement): void {
    this.container.remove();
    host.append(this.container);
    this.get<Canvas>("canvas").resized();
  }

  destroy(): void {
    this.diagram?.destroy();
    this.diagram = undefined;
    this.container.remove();
  }

  private render(document: CanvasDocument): void {
    this.get<Importer>("importer").import(document);
    this.getOptional<CommandStackLike>("commandStack")?.clear(false);
    this.get<EventBus>("eventBus").fire("import.done", {});
  }

  private ensureDiagram(): Diagram {
    this.diagram ??= new Diagram({
      canvas: { container: this.container },
      modules: [...this.modules(), ...(this.options.additionalModules ?? [])],
      palette: { freeArea: this.options.freeArea },
      diagramKeyboard: { undoRedoKeys: this.options.undoRedoKeys ?? true },
      import: { fitOnImport: this.options.fitOnImport ?? true },
    });
    return this.diagram;
  }
}

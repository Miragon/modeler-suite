import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementFactory from "diagram-js/lib/core/ElementFactory";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type { Root, Shape } from "diagram-js/lib/model/Types";
import {
  documentExtensions,
  metaExtensions,
  type ValueChainDocument,
} from "@miragon/value-chain-schema-model";
import type { VcBounds } from "../bounds/index.js";
import type { VcElementFactory } from "../model/index.js";
import { isVcConnection, isVcShape } from "../model/index.js";
import { ROOT_ID, type ImportWarning, type RootBusinessObject } from "./types.js";

/** The margin around the content when an import fits the view, in diagram units. */
const FIT_PADDING = 20;

/** diagram-js rounds its zoom to three decimals: below 0.0005 it reads back 0 and a NaN viewbox. */
const SMALLEST_FIT_ZOOM = 0.001;

type DiagramRoot = Root & { businessObject?: RootBusinessObject };

export interface VcImportConfig {
  /** Fit the view to the content after every import (default true); false leaves it to the host. */
  fitOnImport?: boolean | undefined;
}

/** Renders a validated document onto the canvas past the command stack, so no undo entries. */
export default class VcImporter {
  static $inject = [
    "canvas",
    "elementFactory",
    "vcElementFactory",
    "elementRegistry",
    "eventBus",
    "vcBounds",
    "config.vcImport",
  ];

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly canvas: Canvas,
    private readonly elementFactory: ElementFactory,
    private readonly vcElementFactory: VcElementFactory,
    private readonly elementRegistry: ElementRegistry,
    private readonly eventBus: EventBus,
    private readonly vcBounds: VcBounds,
    private readonly config: VcImportConfig | undefined,
  ) {}

  import(document: ValueChainDocument): ImportWarning[] {
    const warnings: ImportWarning[] = [];
    this.eventBus.fire("import.render.start", { document });

    const root = this.diagramRoot();
    root.businessObject = {
      name: document.meta.name,
      extensions: documentExtensions(document),
      metaExtensions: metaExtensions(document.meta),
    };

    const shapeById = new Map<string, Shape>();
    for (const element of document.elements) {
      const shape = this.vcElementFactory.createElement(element);
      this.canvas.addShape(shape, root);
      shapeById.set(element.id, shape);
    }

    let connectionIndex = 0;
    for (const connection of document.connections) {
      const source = shapeById.get(connection.source);
      const target = shapeById.get(connection.target);
      if (!source || !target) {
        warnings.push({
          message: `Skipped connection "${connection.id}": unresolved endpoint.`,
          connectionId: connection.id,
        });
        continue;
      }
      const element = this.vcElementFactory.createConnection(connection, source, target);
      // At the front of the children, so they paint behind the steps.
      this.canvas.addConnection(element, root, connectionIndex);
      connectionIndex += 1;
    }

    if (this.config?.fitOnImport !== false) {
      this.fitToContent();
    }
    this.eventBus.fire("import.render.done", { document, warnings });
    return warnings;
  }

  /** Removes all imported elements and document meta, tolerating elements already gone. */
  clear(): void {
    const roots = new Set<unknown>(this.canvas.getRootElements());
    for (const element of [...this.elementRegistry.getAll()]) {
      if (roots.has(element)) {
        if (element.id === ROOT_ID) {
          element.businessObject = undefined;
        }
        continue;
      }
      try {
        if (isVcConnection(element)) {
          this.canvas.removeConnection(element);
        } else if (isVcShape(element)) {
          this.canvas.removeShape(element);
        }
      } catch {
        // Already removed with an earlier element.
      }
    }
  }

  /**
   * The diagram's root, created on the first import. The implicit root diagram-js creates when
   * asked before (an export, a palette create) goes, or it would stay in the registry.
   */
  private diagramRoot(): DiagramRoot {
    let root = this.elementRegistry.get(ROOT_ID) as DiagramRoot | undefined;
    if (!root) {
      root = this.elementFactory.createRoot({ id: ROOT_ID }) as DiagramRoot;
      this.canvas.setRootElement(root);
    }
    for (const other of this.canvas.getRootElements()) {
      if (other !== root) {
        this.canvas.removeRootElement(other);
      }
    }
    return root;
  }

  /**
   * Centres the content at the largest zoom that shows it, never above 100% (guide §5.9); an empty
   * diagram shows its origin at 100%.
   */
  private fitToContent(): void {
    const { width, height } = this.canvas.getSize();
    if (!(width > 0 && height > 0)) {
      return;
    }
    const bounds = this.vcBounds.contentBounds(FIT_PADDING);
    if (!bounds) {
      this.canvas.viewbox({ x: 0, y: 0, width, height });
      return;
    }
    const scale = Math.max(
      Math.min(width / bounds.width, height / bounds.height, 1),
      SMALLEST_FIT_ZOOM,
    );
    this.canvas.viewbox({
      x: bounds.x + bounds.width / 2 - width / 2 / scale,
      y: bounds.y + bounds.height / 2 - height / 2 / scale,
      width: width / scale,
      height: height / scale,
    });
  }
}

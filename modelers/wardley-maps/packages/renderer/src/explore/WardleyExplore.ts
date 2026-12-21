import type Canvas from "diagram-js/lib/core/Canvas";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type EventBus from "diagram-js/lib/core/EventBus";
import type ContextPad from "diagram-js/lib/features/context-pad/ContextPad";
import type Outline from "diagram-js/lib/features/outline/Outline";
import type Overlays from "diagram-js/lib/features/overlays/Overlays";
import type Selection from "diagram-js/lib/features/selection/Selection";
import type { Element } from "diagram-js/lib/model/Types";
import type { Injector } from "didi";
import type { WardleyExporter } from "../io/index.js";
import type { WardleyReadOnly } from "../read-only/index.js";
import { EXPLORE_MARKERS } from "../draw/index.js";
import {
  isWardleyConnection,
  isWardleyShape,
  type WardleyShape,
  type WardleyShapeType,
} from "../model/index.js";
import { ExploreGraphWalk, type ExploreDirection } from "./explore-graph.js";
import {
  CanvasGraphReader,
  EMPTY_GRAPH,
  type CanvasGraph,
  type ExploredElement,
  type GraphKind,
} from "./canvas-graph.js";
import { ExploreViewport } from "./ExploreViewport.js";

/**
 * Fired with an `ExploreChangedEvent` after every change of explore mode, once the canvas shows
 * it. The renderer's own explore chrome listens above the default priority, so a host listener
 * that destroys the modeler comes last.
 */
export const EXPLORE_CHANGED = "wardley.explore.changed";

/** The diagram-js overlay type of explore mode's chrome on the elements. */
export const EXPLORE_OVERLAY_TYPE = "wardley-explore";

/** `"pick"` until a start component is chosen (or after everything was hidden again). */
export type ExplorePhase = "pick" | "exploring";

/** The payload of `EXPLORE_CHANGED`. */
export interface ExploreChangedEvent {
  active: boolean;
  phase: ExplorePhase | undefined;
  /** The components that show, pipeline members their anchor brings along included. */
  visibleCount: number;
  totalCount: number;
  fadeRest: boolean;
  canStepBack: boolean;
}

export interface ExploreCounts {
  visible: number;
  total: number;
}

/** A component of the value chain, as a start menu lists it. */
export interface ExploreNode {
  /** The id of its element on the canvas. */
  readonly id: string;
  readonly label: string;
  readonly type: WardleyShapeType;
}

const EXPLORING_CLASS = "wardley-exploring";
const PICKING_CLASS = "wardley-explore-picking";
const FADED_CLASS = "wardley-explore-faded";
const HINT_CLASS = "wardley-explore-hint";

const PICK_HINT = "Pick a component to start from.";

/** Ahead of diagram-js's selection on click, so a pick starts from the node instead. */
const PICK_PRIORITY = 1500;
/**
 * After every other listener of a selection change: the selection without the hidden elements then
 * reaches all of them last, as the selection that holds.
 */
const SELECTION_FILTER_PRIORITY = 250;
/** Ahead of diagram-js's tool manager, which arms the lasso on the same event. */
const LASSO_VETO_PRIORITY = 2000;

/** The draw tool, as far as explore mode ends it. */
interface DrawToolLine {
  holdsLine(): boolean;
  finish(): void;
}

/**
 * Explore mode: the map shown step by step along its value chain, from one component to what it
 * needs (dependencies) and what needs it (dependents). Everything not revealed is hidden, or drawn
 * faded with `setFadeRest(true)`; the exports show only what shows. Exploring changes nothing: no
 * command runs, the elements and the document stay as they are, and the canvas is locked for a
 * reason of its own (`setExploreLock`), which the host's document lock neither ends nor shows.
 * The revealed components are kept by document id, so a re-import keeps them.
 *
 * Every method that takes an id takes the id of the element on the canvas.
 */
export default class WardleyExplore {
  static $inject = [
    "eventBus",
    "canvas",
    "elementRegistry",
    "selection",
    "overlays",
    "wardleyReadOnly",
    "wardleyExporter",
    "injector",
  ];

  private active = false;
  /** The revealed components, by document id: `visibleNodeIds` derives what shows from them. */
  private visible = new Set<string>();
  private shownNodes = new Set<string>();
  private readonly history: Array<Set<string>> = [];
  private lastRevealed = new Set<string>();
  private fadeRest = false;
  private canvasGraph: CanvasGraph = EMPTY_GRAPH;
  private hiddenElements = new Set<unknown>();
  /**
   * There for the modeler's lifetime, empty outside explore mode: a screen reader announces a
   * change of a live region, not always one inserted with its text.
   */
  private readonly hint: HTMLElement;
  private readonly outline: Outline | null;
  private readonly graphReader: CanvasGraphReader;
  private readonly viewport: ExploreViewport;

  // oxlint-disable-next-line max-params -- didi injects the services by position
  constructor(
    private readonly eventBus: EventBus,
    private readonly canvas: Canvas,
    private readonly elementRegistry: ElementRegistry,
    private readonly selection: Selection,
    private readonly overlays: Overlays,
    private readonly readOnly: WardleyReadOnly,
    private readonly exporter: WardleyExporter,
    private readonly injector: Injector,
  ) {
    this.outline = injector.get<Outline | null>("outline", false) ?? null;
    this.hint = document.createElement("div");
    this.hint.className = HINT_CLASS;
    this.hint.setAttribute("role", "status");
    this.hint.setAttribute("aria-live", "polite");
    canvas.getContainer().append(this.hint);
    this.graphReader = new CanvasGraphReader(elementRegistry, exporter);
    this.viewport = new ExploreViewport(canvas, elementRegistry, this.hint);
    eventBus.on("element.click", PICK_PRIORITY, (event: { element?: unknown }) =>
      this.pick(event.element),
    );
    eventBus.on("selection.changed", SELECTION_FILTER_PRIORITY, () => {
      if (this.active && this.phase() === "exploring") this.dropHiddenFromSelection();
    });
    eventBus.on(["lasso.init", "lasso.selection.init"], LASSO_VETO_PRIORITY, () =>
      this.active ? false : undefined,
    );
    // Every import draws new elements without the markers, also the one that puts the previous
    // map back after a failed render.
    eventBus.on("import.done", () => {
      if (this.active) this.reapply({ keepRevealed: false });
    });
    // An import clears the history (`trigger: "clear"`) before its `import.done`.
    eventBus.on("commandStack.changed", (event?: { trigger?: string }) => {
      if (this.active && event?.trigger !== "clear") this.reapply({ keepRevealed: true });
    });
    eventBus.on("diagram.clear", () => this.leaveQuietly());
    eventBus.on("diagram.destroy", () => {
      this.hint.remove();
      this.active = false;
    });
  }

  /** The graph of the map as explore mode read it last. */
  private get graphWalk(): ExploreGraphWalk {
    return new ExploreGraphWalk(this.canvasGraph.graph);
  }

  isActive(): boolean {
    return this.active;
  }

  phase(): ExplorePhase | undefined {
    if (!this.active) return undefined;
    return this.shownNodes.size > 0 ? "exploring" : "pick";
  }

  /**
   * Starts explore mode at `startNodeId`, else at the one selected component, else with the pick
   * phase; does nothing while it runs.
   */
  enter(startNodeId?: string): void {
    if (this.active) return;
    this.saveHeldLine();
    this.readOnly.setExploreLock(true);
    this.canvasGraph = this.graphReader.read();
    this.active = true;
    const start = startNodeId === undefined ? this.selectedNodeId() : this.nodeIdOf(startNodeId);
    this.history.length = 0;
    this.lastRevealed = new Set();
    this.visible = new Set(start === undefined ? [] : [start]);
    this.shownNodes = this.graphWalk.visibleNodeIds(this.visible);
    this.render();
    if (start === undefined) this.dropHiddenFromSelection();
    else this.selectNode(start);
    this.announce();
  }

  /** Shows the whole map again and lifts the lock; the selection stays. */
  exit(): void {
    if (!this.active) return;
    this.active = false;
    this.clearPresentation();
    this.forget();
    this.readOnly.setExploreLock(false);
    this.reopenContextPad();
    this.announce();
  }

  toggle(): void {
    if (this.active) this.exit();
    else this.enter();
  }

  /** Shows `nodeId` alone and selects it; from the pick phase this is no step to go back to. */
  startFrom(nodeId: string): void {
    const id = this.active ? this.nodeIdOf(nodeId) : undefined;
    if (id === undefined) return;
    this.change(new Set([id]), { record: this.phase() === "exploring", select: id });
  }

  /** Reveals what a shown component needs (`"dependencies"`) or what needs it, one level deep. */
  revealNeighbours(nodeId: string, direction: ExploreDirection): void {
    this.revealFrom(nodeId, (id) => this.graphWalk.neighboursOf(id, direction));
  }

  /** Reveals the whole chain from a shown component in `direction`. */
  revealChain(nodeId: string, direction: ExploreDirection): void {
    this.revealFrom(nodeId, (id) => this.graphWalk.chainOf(id, direction));
  }

  /**
   * Hides a revealed component; hiding the last one goes back to the pick phase. Does nothing where
   * `canHide` is false.
   */
  hide(nodeId: string): void {
    const id = this.hideableId(nodeId);
    if (id !== undefined) this.change(WardleyExplore.#without(this.visible, id), { record: true });
  }

  /**
   * Whether hiding a component hides something: a member that its pipeline's anchor brings along
   * stays while the anchor shows.
   */
  canHide(nodeId: string): boolean {
    return this.hideableId(nodeId) !== undefined;
  }

  private hideableId(nodeId: string): string | undefined {
    const id = this.active ? this.nodeIdOf(nodeId) : undefined;
    if (id === undefined || !this.visible.has(id)) return undefined;
    const shownWithout = this.graphWalk.visibleNodeIds(WardleyExplore.#without(this.visible, id));
    return WardleyExplore.#sameMembers(shownWithout, this.shownNodes) ? undefined : id;
  }

  showAll(): void {
    if (!this.active) return;
    this.change(new Set(this.canvasGraph.nodes), { record: true });
  }

  /** Goes back to what showed before the last step; the components gone since stay hidden. */
  stepBack(): void {
    const previous = this.active ? this.history.pop() : undefined;
    if (!previous) return;
    this.show(previous);
    this.dropHiddenFromSelection();
    this.announce();
  }

  /** Back to the pick phase, without a step to go back to. */
  restart(): void {
    if (!this.active || (this.phase() === "pick" && this.history.length === 0)) return;
    this.history.length = 0;
    this.show(new Set());
    this.dropHiddenFromSelection();
    this.announce();
  }

  /** Draws what is hidden faded instead of leaving it out; the pick phase always does. */
  setFadeRest(on: boolean): void {
    if (this.fadeRest === on) return;
    this.fadeRest = on;
    if (this.active) this.renderContainer();
    this.announce();
  }

  isFadeRest(): boolean {
    return this.fadeRest;
  }

  canStepBack(): boolean {
    return this.active && this.history.length > 0;
  }

  /** The components that show and all of them; `{ visible: 0, total: 0 }` outside explore mode. */
  counts(): ExploreCounts {
    if (!this.active) return { visible: 0, total: 0 };
    return { visible: this.shownNodes.size, total: this.canvasGraph.nodes.size };
  }

  /** Whether explore mode hides `element` (drawn faded or not at all); false outside it. */
  isHidden(element: unknown): boolean {
    return this.active && this.hiddenElements.has(element);
  }

  /** Whether `element` is a component that shows while exploring, the one the explore keys use. */
  isVisibleNode(element: unknown): boolean {
    const id = this.active ? this.canvasGraph.idByElement.get(element) : undefined;
    return id !== undefined && this.shownNodes.has(id);
  }

  /**
   * How many components next to a component are hidden in `direction`: one level, or the whole
   * chain with `chain`. 0 outside explore mode.
   */
  hiddenCount(nodeId: string, direction: ExploreDirection, chain = false): number {
    const id = this.active ? this.nodeIdOf(nodeId) : undefined;
    if (id === undefined) return 0;
    return chain
      ? this.graphWalk.hiddenChainCount(this.visible, id, direction)
      : this.graphWalk.hiddenNeighbourCount(this.visible, id, direction);
  }

  /** The name of an element, as its label shows it; undefined for an unknown id. */
  labelOf(elementId: string): string | undefined {
    const element: unknown = this.elementRegistry.get(elementId);
    return isWardleyShape(element) ? element.wardleyLabel : undefined;
  }

  /** Every component of the value chain, sorted by name. */
  nodes(): ExploreNode[] {
    const { nodes, elementById } = this.active ? this.canvasGraph : this.graphReader.read();
    return [...nodes]
      .map((id) => elementById.get(id))
      .filter(isWardleyShape)
      .map((shape) => ({ id: shape.id, label: shape.wardleyLabel, type: shape.wardleyType }))
      .sort((first, second) => first.label.localeCompare(second.label));
  }

  /** The components that show, in the order of the canvas. */
  visibleNodes(): WardleyShape[] {
    if (!this.active) return [];
    return [...this.shownNodes]
      .map((id) => this.canvasGraph.elementById.get(id))
      .filter(isWardleyShape);
  }

  /**
   * Makes an element show for a host that points at it: a hidden component is revealed (a step),
   * a link between components reveals both its ends, anything else shows once everything does.
   * What explore mode cannot show (commentary on a map without components) ends explore mode.
   * Returns whether the element shows then, which outside explore mode every element does.
   */
  revealElement(elementId: string): boolean {
    const element: unknown = this.elementRegistry.get(elementId);
    if (!isWardleyShape(element) && !isWardleyConnection(element)) return false;
    if (!this.isHidden(element)) return true;
    const id = this.canvasGraph.idByElement.get(element);
    const kind = id === undefined ? undefined : this.canvasGraph.kindById.get(id);
    const nodes = id === undefined ? [] : this.nodesThatReveal(id, kind);
    if (nodes.length === 0) this.showAll();
    else if (this.phase() === "pick" && nodes.length === 1) this.startFrom(nodes[0]!.id);
    else
      this.change(new Set([...this.visible, ...nodes.map((node) => this.idOf(node))]), {
        record: true,
      });
    if (this.isHidden(element)) this.exit();
    return !this.isHidden(element);
  }

  private nodesThatReveal(id: string, kind: GraphKind | undefined): ExploredElement[] {
    const { graph, elementById, nodes } = this.canvasGraph;
    let nodeIdsToShow: string[];
    if (kind === "node") nodeIdsToShow = [id];
    else if (kind === "pipelineFrame")
      nodeIdsToShow = graph.elements
        .filter((element) => element.anchorOfPipeline === id)
        .map((element) => element.id);
    else if (kind === "link") {
      const link = graph.links.find((candidate) => candidate.id === id);
      const ends = link ? [link.from, link.to] : [];
      nodeIdsToShow = ends.every((end) => nodes.has(end)) ? ends : [];
    } else nodeIdsToShow = [];
    return nodeIdsToShow
      .map((nodeId) => elementById.get(nodeId))
      .filter((element): element is ExploredElement => element !== undefined);
  }

  private idOf(element: ExploredElement): string {
    return this.canvasGraph.idByElement.get(element) ?? element.id;
  }

  private revealFrom(nodeId: string, reachedFrom: (id: string) => string[]): void {
    const id = this.active ? this.nodeIdOf(nodeId) : undefined;
    if (id === undefined || !this.shownNodes.has(id)) return;
    const added = reachedFrom(id).filter((reached) => !this.shownNodes.has(reached));
    if (added.length === 0) return;
    this.change(new Set([...this.visible, ...added]), { record: true });
  }

  /** A step: steps that show what already shows change nothing and leave no history. */
  private change(next: ReadonlySet<string>, options: { record: boolean; select?: string }): void {
    const shown = this.graphWalk.visibleNodeIds(next);
    const changed = !WardleyExplore.#sameMembers(shown, this.shownNodes);
    if (changed) {
      if (options.record) this.history.push(new Set(this.visible));
      this.show(next);
    }
    if (options.select === undefined) this.dropHiddenFromSelection();
    else this.selectNode(options.select);
    if (changed) this.announce();
  }

  private show(next: ReadonlySet<string>): void {
    const before = this.shownNodes;
    this.visible = new Set([...next].filter((id) => this.canvasGraph.nodes.has(id)));
    this.shownNodes = this.graphWalk.visibleNodeIds(this.visible);
    this.lastRevealed = new Set([...this.shownNodes].filter((id) => !before.has(id)));
    this.render();
    this.viewport.bringIntoView(
      [...this.lastRevealed]
        .map((id) => this.canvasGraph.elementById.get(id))
        .filter(isWardleyShape),
    );
  }

  /**
   * After an import or a command the canvas holds other elements: the revealed components that
   * are still there show again, anything new stays hidden.
   */
  private reapply({ keepRevealed }: { keepRevealed: boolean }): void {
    this.canvasGraph = this.graphReader.read();
    const { nodes } = this.canvasGraph;
    this.visible = new Set([...this.visible].filter((id) => nodes.has(id)));
    this.shownNodes = this.graphWalk.visibleNodeIds(this.visible);
    this.lastRevealed = keepRevealed
      ? new Set([...this.lastRevealed].filter((id) => this.shownNodes.has(id)))
      : new Set();
    this.render();
    this.dropHiddenFromSelection();
    this.announce();
  }

  private pick(element: unknown): false | undefined {
    if (!this.active || this.phase() !== "pick" || !isWardleyShape(element)) return undefined;
    const id = this.canvasGraph.idByElement.get(element);
    if (id === undefined || !this.canvasGraph.nodes.has(id)) return undefined;
    this.startFrom(element.id);
    return false;
  }

  private render(): void {
    const picking = this.shownNodes.size === 0;
    const shown = picking ? new Set<string>() : this.graphWalk.visibleElementIds(this.visible);
    const hidden = new Set<unknown>();
    for (const [id, element] of this.canvasGraph.elementById) {
      const kind = this.canvasGraph.kindById.get(id);
      const isHidden = !shown.has(id);
      const revealed = !isHidden && this.lastRevealed.has(id);
      if (isHidden) hidden.add(element);
      this.mark(element, EXPLORE_MARKERS.hidden, isHidden);
      this.mark(element, EXPLORE_MARKERS.pickable, picking && kind === "node");
      this.mark(element, EXPLORE_MARKERS.commentary, this.canvasGraph.commentary.has(id));
      this.mark(element, EXPLORE_MARKERS.revealed, revealed);
      // diagram-js draws an outline only once its element was hovered or selected, and a revealed
      // component was hidden until now.
      if (revealed) this.outline?.createOutline(element as unknown as Element);
    }
    this.hiddenElements = hidden;
    this.renderContainer();
  }

  private renderContainer(): void {
    const picking = this.phase() === "pick";
    const classes = this.outerContainer().classList;
    classes.toggle(EXPLORING_CLASS, this.active);
    classes.toggle(PICKING_CLASS, picking);
    classes.toggle(FADED_CLASS, picking || (this.active && this.fadeRest));
    this.renderHint();
  }

  private renderHint(): void {
    const { visible, total } = this.counts();
    let text = "";
    if (this.phase() === "pick") text = PICK_HINT;
    else if (this.active)
      text = `${visible} of ${total} ${total === 1 ? "component" : "components"}`;
    if (this.hint.textContent !== text) this.hint.textContent = text;
  }

  private mark(element: ExploredElement, marker: string, on: boolean): void {
    if (this.canvas.hasMarker(element, marker) === on) return;
    if (on) this.canvas.addMarker(element, marker);
    else this.canvas.removeMarker(element, marker);
  }

  private clearPresentation(): void {
    for (const element of this.elementRegistry.getAll()) {
      if (!isWardleyShape(element) && !isWardleyConnection(element)) continue;
      for (const marker of Object.values(EXPLORE_MARKERS)) this.mark(element, marker, false);
    }
    this.overlays.remove({ type: EXPLORE_OVERLAY_TYPE });
    this.renderContainer();
  }

  private forget(): void {
    this.visible = new Set();
    this.shownNodes = new Set();
    this.history.length = 0;
    this.lastRevealed = new Set();
    this.hiddenElements = new Set();
    this.canvasGraph = EMPTY_GRAPH;
  }

  /** A line the draw tool holds is saved, as the switch to another tool saves it (#485). */
  private saveHeldLine(): void {
    const drawTool = this.injector.get<DrawToolLine | null>("wardleyDrawTool", false);
    if (drawTool?.holdsLine()) drawTool.finish();
  }

  /** `diagram.clear` empties the canvas: explore mode ends without an event. */
  private leaveQuietly(): void {
    if (!this.active) return;
    this.active = false;
    this.clearPresentation();
    this.forget();
    this.readOnly.setExploreLock(false);
  }

  private announce(): void {
    const { visible, total } = this.counts();
    const event: ExploreChangedEvent = {
      active: this.active,
      phase: this.phase(),
      visibleCount: visible,
      totalCount: total,
      fadeRest: this.fadeRest,
      canStepBack: this.canStepBack(),
    };
    this.eventBus.fire(EXPLORE_CHANGED, event);
  }

  private dropHiddenFromSelection(): void {
    const selected = this.selection.get();
    const kept = selected.filter((element) => !this.hiddenElements.has(element));
    if (kept.length !== selected.length) this.selection.select(kept);
  }

  private selectNode(id: string): void {
    const element = this.canvasGraph.elementById.get(id);
    if (element) this.selection.select(element as unknown as Element);
  }

  private selectedNodeId(): string | undefined {
    const selected = this.selection.get();
    return selected.length === 1 ? this.nodeIdOf((selected[0] as { id: string }).id) : undefined;
  }

  /** The document id of the component with the canvas id `elementId`. */
  private nodeIdOf(elementId: string): string | undefined {
    const element: unknown = this.elementRegistry.get(elementId);
    const id = element === undefined ? undefined : this.canvasGraph.idByElement.get(element);
    return id !== undefined && this.canvasGraph.nodes.has(id) ? id : undefined;
  }

  /** The pad shows the entries of the mode the canvas is in now. */
  private reopenContextPad(): void {
    const contextPad = this.injector.get<ContextPad | null>("contextPad", false);
    const selected = this.selection.get() as Element[];
    if (!contextPad?.isOpen() || selected.length === 0) return;
    contextPad.open(selected.length === 1 ? selected[0]! : selected, true);
  }

  private outerContainer(): HTMLElement {
    const container = this.canvas.getContainer();
    return (container.closest(".wardley-container") as HTMLElement | null) ?? container;
  }

  static #sameMembers(first: ReadonlySet<string>, second: ReadonlySet<string>): boolean {
    return first.size === second.size && [...first].every((id) => second.has(id));
  }

  static #without(ids: ReadonlySet<string>, id: string): Set<string> {
    const rest = new Set(ids);
    rest.delete(id);
    return rest;
  }
}

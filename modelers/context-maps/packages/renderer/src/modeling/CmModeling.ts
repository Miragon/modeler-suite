import type CommandStack from "diagram-js/lib/command/CommandStack";
import type ElementRegistry from "diagram-js/lib/core/ElementRegistry";
import type GraphicsFactory from "diagram-js/lib/core/GraphicsFactory";
import {
  isSymmetricPattern,
  type DownstreamRole,
  type RelationshipPattern,
  type SubdomainType,
  type UpstreamRole,
} from "@miragon/context-maps-schema-model";
import type { CmContext, CmElement, CmRelationship } from "../model/index.js";
import { isCmRelationship } from "../model/index.js";
import { PropertyCommands } from "@miragon/modeler-diagram-js";
import SwapEndsHandler, { type SwapEndsContext } from "./cmd/SwapEndsHandler.js";
import UpdateTitleHandler, { type UpdateTitleContext } from "./cmd/UpdateTitleHandler.js";

const SWAP_ENDS = "relationship.swapEnds";
const UPDATE_TITLE = "map.updateTitle";

/**
 * The Context Maps changes through the command stack, one method per intent. Only this class
 * writes an element's properties.
 */
export default class CmModeling {
  static $inject = ["commandStack", "elementRegistry", "graphicsFactory"];

  readonly #properties: PropertyCommands;

  constructor(
    private readonly commandStack: CommandStack,
    private readonly elementRegistry: ElementRegistry,
    private readonly graphicsFactory: GraphicsFactory,
  ) {
    this.#properties = new PropertyCommands(commandStack);
    commandStack.registerHandler(SWAP_ENDS, SwapEndsHandler);
    commandStack.registerHandler(UPDATE_TITLE, UpdateTitleHandler);
  }

  /** Rename the diagram (undoable). Throws while no document is loaded. */
  setTitle(title: string): void {
    this.commandStack.execute(UPDATE_TITLE, { title } as UpdateTitleContext);
  }

  /** diagram-js redraws on `elements.changed` only when `element.parent` is set. */
  private redraw(element: CmElement): void {
    const gfx = this.elementRegistry.getGraphics(element);
    if (!gfx) return;
    this.graphicsFactory.update(isCmRelationship(element) ? "connection" : "shape", element, gfx);
  }

  /** Swap the two ends of a relationship (reverse upstream/downstream). */
  swapEnds(relationship: CmRelationship): void {
    this.commandStack.execute(SWAP_ENDS, {
      connection: relationship,
    } as unknown as SwapEndsContext);
    this.redraw(relationship);
  }

  /** The one write of an element's properties: one undo step, redrawn at once. */
  #set(element: CmElement, properties: Readonly<Record<string, unknown>>): void {
    this.#properties.set(element, properties);
    this.redraw(element);
  }

  /** Rename / relabel any element. */
  updateLabel(element: CmElement, label: string): void {
    this.#set(element, { cmLabel: label || undefined });
  }

  setSubdomainType(context: CmContext, subdomainType: SubdomainType | undefined): void {
    this.#set(context, { subdomainType });
  }

  setTeam(context: CmContext, team: string | undefined): void {
    this.#set(context, { team: team || undefined });
  }

  setDescription(element: CmElement, description: string | undefined): void {
    this.#set(element, { description: description || undefined });
  }

  /** Set or clear per-element colour overrides (`undefined` reverts to default). */
  setColors(context: CmContext, fill: string | undefined, stroke: string | undefined): void {
    this.#set(context, { fill, stroke });
  }

  /**
   * Switch the pattern and sanitise the roles so the result is always valid:
   * symmetric patterns carry no roles; customer-supplier drops the inapplicable
   * OHS (upstream) and CF (downstream).
   */
  setPattern(relationship: CmRelationship, pattern: RelationshipPattern): void {
    const props: Record<string, unknown> = { pattern };
    if (isSymmetricPattern(pattern)) {
      props.upstreamRoles = undefined;
      props.downstreamRoles = undefined;
    } else if (pattern === "customer-supplier") {
      const up = (relationship.upstreamRoles ?? []).filter((r) => r !== "OHS");
      const down = (relationship.downstreamRoles ?? []).filter((r) => r !== "CF");
      props.upstreamRoles = up.length ? up : undefined;
      props.downstreamRoles = down.length ? down : undefined;
    }
    this.#set(relationship, props);
  }

  setUpstreamRoles(relationship: CmRelationship, roles: UpstreamRole[]): void {
    this.#set(relationship, { upstreamRoles: roles.length ? roles : undefined });
  }

  setDownstreamRoles(relationship: CmRelationship, roles: DownstreamRole[]): void {
    this.#set(relationship, { downstreamRoles: roles.length ? roles : undefined });
  }

  setImplementationTechnology(relationship: CmRelationship, tech: string | undefined): void {
    this.#set(relationship, { implementationTechnology: tech || undefined });
  }
}

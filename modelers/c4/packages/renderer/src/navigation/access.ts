import type EventBus from "diagram-js/lib/core/EventBus";
import type { ParseResult } from "@miragon/c4-dsl";
import type { ViewEntry, ViewMembers, Workspace } from "@miragon/c4-schema-model";
import type { DocumentStore } from "../document/index.js";
import type { C4Engine } from "../engine/index.js";
import { READ_ONLY_CHANGED_EVENT } from "../read-only/index.js";
import { TEXT_REBASED_EVENT } from "../model/index.js";
import type { C4DialogModeler } from "./types.js";

interface EditLock {
  isReadOnly(): boolean;
}

/**
 * The events after which a dialog or panel shows the document anew; the lock's change too, which
 * enables or disables what edits it, and a rebase, which moves the lines without an edit.
 */
export const DOCUMENT_EVENTS: readonly string[] = [
  "import.done",
  "commandStack.changed",
  "c4.view.changed",
  TEXT_REBASED_EVENT,
  READ_ONLY_CHANGED_EVENT,
];

export class ModelerAccess {
  constructor(private readonly modeler: C4DialogModeler) {}

  /** A service of the diagram, or undefined where the mount has none (the viewer has no modeling). */
  service<T>(name: string): T | undefined {
    try {
      return this.modeler.diagram.get<T>(name) ?? undefined;
    } catch {
      return undefined;
    }
  }

  parse(): ParseResult {
    return this.modeler.diagram.get<DocumentStore>("c4Document").current().parse;
  }

  workspace(): Workspace {
    return this.parse().workspace;
  }

  members(view: ViewEntry): ViewMembers {
    return this.modeler.diagram.get<C4Engine>("c4Engine").members(this.workspace(), view);
  }

  eventBus(): EventBus {
    return this.modeler.diagram.get<EventBus>("eventBus");
  }

  /** The read-only lock holds, or the mount edits nothing (the viewer). */
  isLocked(): boolean {
    if (this.service("modeling") === undefined) return true;
    return this.service<EditLock>("readOnly")?.isReadOnly() === true;
  }
}

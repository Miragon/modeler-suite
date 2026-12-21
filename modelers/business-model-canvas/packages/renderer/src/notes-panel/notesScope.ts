import type { NotesScope } from "@miragon/business-model-canvas-schema-model";

/**
 * A place notes belong to, as the panel and the markers compare it.
 */
export class NotesPlace {
  constructor(private readonly scope: NotesScope) {}

  equals(other: NotesScope): boolean {
    return JSON.stringify(this.scope) === JSON.stringify(other);
  }
}

import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { C4Workspace, type ModelElement } from "@miragon/c4-schema-model";
import { parseWorkspace } from "../parse.js";
import type { ParseResult } from "../types.js";

const KIND_NAMES: Readonly<Record<ModelElement["kind"], string>> = {
  person: "Person",
  softwareSystem: "Software system",
  container: "Container",
  component: "Component",
  custom: "Element",
};

/**
 * A workspace's Structurizr DSL text, read once: what the parser found in it, and what a reader
 * sees in it (the elements of the model, the relationships written between them, the views).
 */
export class WorkspaceReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = parseWorkspace(text);
  }

  /**
   * The errors and warnings of the parser, with their ranges. An info describes what the modeler
   * keeps for Structurizr, not something to fix, so it is no finding.
   */
  findings(): Finding[] {
    return this.#parsed.diagnostics.flatMap((diagnostic) =>
      diagnostic.severity === "info"
        ? []
        : [
            {
              code: diagnostic.code,
              severity: diagnostic.severity,
              line: diagnostic.line,
              column: diagnostic.column,
              endLine: diagnostic.endLine,
              endColumn: diagnostic.endColumn,
              message: diagnostic.message,
            },
          ],
    );
  }

  outline(): ModelOutline {
    const { workspace } = this.#parsed;
    const byId = new Map(workspace.elements.map((element) => [element.id, element]));
    const nameOf = (id: string) => byId.get(id)?.name ?? id;
    const elements = workspace.elements.map((element) => {
      const parent = element.parentId === undefined ? undefined : byId.get(element.parentId);
      const within = parent === undefined ? "" : ` (in ${parent.name})`;
      return `${KIND_NAMES[element.kind]}: ${element.name}${within}`;
    });
    const relationships = workspace.relationships
      .filter((relationship) => !relationship.implied)
      .map((relationship) => {
        const ends = `${nameOf(relationship.sourceId)} → ${nameOf(relationship.destinationId)}`;
        return relationship.description === "" ? ends : `${ends}: ${relationship.description}`;
      });
    const views = C4Workspace.of(workspace)
      .catalog()
      .list()
      .filter((entry) => entry.state === "written")
      .map((entry) => entry.title);
    return new ModelOutline(
      [
        { title: "Elements", lines: elements },
        { title: "Relationships", lines: relationships },
        { title: "Views", lines: views },
      ].filter((section) => section.lines.length > 0),
    );
  }
}

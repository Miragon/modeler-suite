import type { EditorModule, TextRules } from "@miragon/board-host";
import { createCollaborativeModeler } from "@miragon/team-topologies-renderer";
import { Topology } from "@miragon/team-topologies-schema-model";
import "@miragon/team-topologies-renderer/assets/team-topologies.css";

/**
 * The text of a team topology as the board compares it.
 */
class TopologyText {
  constructor(private readonly text: string) {}

  /** The canonical form of a document text, or undefined while it is invalid. */
  canonical(): string | undefined {
    const { text } = this;
    try {
      return Topology.parse(text).text();
    } catch {
      return undefined;
    }
  }
}

export const create: EditorModule["create"] = (options) => createCollaborativeModeler(options);

export const text: NonNullable<EditorModule["text"]> = (modeler): TextRules => ({
  exported: () => modeler.exportText(),
  same: (candidate) => new TopologyText(candidate).canonical() === modeler.exportText(),
});

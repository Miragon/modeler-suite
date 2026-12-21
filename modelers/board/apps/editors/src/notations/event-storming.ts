import type { EditorModule, TextRules } from "@miragon/board-host";
import { createCollaborativeModeler } from "@miragon/event-storming-renderer";
import "@miragon/event-storming-renderer/assets/event-storming.css";

/**
 * The text of an Event Storming board as the board compares it.
 */
class StormText {
  constructor(private readonly text: string) {}

  /** Line endings and the whitespace around a board are what a save changes, not the canvas. */
  same(other: string): boolean {
    return this.text.replace(/\r\n/g, "\n").trim() === other.replace(/\r\n/g, "\n").trim();
  }
}

export const create: EditorModule["create"] = (options) => createCollaborativeModeler(options);

export const text: NonNullable<EditorModule["text"]> = (modeler): TextRules => ({
  exported: () => modeler.exportText(),
  same: (candidate) => new StormText(candidate).same(modeler.exportText()),
});

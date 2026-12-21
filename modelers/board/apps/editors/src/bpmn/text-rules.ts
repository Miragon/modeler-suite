import type { EmbeddableModeler, TextRules } from "@miragon/board-host";

/**
 * The XML of a BPMN file as the canvas reads it.
 */
class BpmnText {
  constructor(private readonly text: string) {}

  /** Line endings and the whitespace around the XML are no change of the canvas. */
  same(other: string): boolean {
    return this.text.replace(/\r\n/g, "\n").trim() === other.replace(/\r\n/g, "\n").trim();
  }
}

/**
 * The modeler hands back the file's own text until the first edit, and bpmn-js's formatted XML
 * from then on: opening a file never rewrites it, and a text from outside that differs only in its
 * line endings is not imported again. Kept apart from the notation module, which loads the
 * modeler, so that a test in Node reads the rules alone.
 */
export const bpmnTextRules = (embedded: EmbeddableModeler): TextRules => ({
  exported: () => embedded.exportText(),
  same: (candidate, reconciled) =>
    new BpmnText(candidate).same(reconciled) || new BpmnText(candidate).same(embedded.exportText()),
});

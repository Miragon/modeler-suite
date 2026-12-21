import { BusinessModelCanvas, METHOD_ORDER } from "@miragon/business-model-canvas-schema-model";
import { parseText } from "../parse.js";
import { serializeText } from "../serialize.js";

/** The Miragon example, canonical: example/miragon.bmc, which test/notation/index.test.ts keeps this copy equal to. */
export const EXAMPLE_TEXT = `version: 1
canvas:
  title: Miragon Modeler Suite
customer-segments:
  items:
    - id: consultants
      text: Process consultants
      color: sky
    - id: agent-teams
      text: Teams that code with agents
      color: peach
    - id: architects
      text: Architects who model in text
      color: lagoon
value-propositions:
  items:
    - id: plain-text-models
      text: Models as plain text that agents can edit
      color: peach
    - id: one-look
      text: One look across every notation
      notes:
        - text: Reason to switch, or nice to have?
    - id: diagrams-next-to-code
      text: Diagrams that live next to the code
      color: lagoon
channels:
  items:
    - id: orca-catalog
      text: Orca plugin catalog
      color: peach
    - id: vscode-marketplace
      text: VS Code Marketplace
    - id: workshops
      text: Workshops and talks
      color: sky
customer-relationships:
  items:
    - id: self-service
      text: Self-service with examples
    - id: coaching
      text: Training and coaching
      color: sky
revenue-streams:
  items:
    - id: consulting
      text: Consulting projects
      color: sky
    - id: free-tier
      text: Free tier (for students)
key-resources:
  items:
    - id: platform
      text: Shared modeler platform
    - id: design-system
      text: Design system
key-activities:
  items:
    - id: build-modelers
      text: Build and maintain the modelers
    - id: write-skills
      text: Write the Claude skills
key-partners:
  items:
    - id: bpmn-io
      text: bpmn.io community
    - id: orca-team
      text: Orca team
cost-structure:
  items:
    - id: engineering
      text: Engineering time
    - id: ci
      text: CI and release infrastructure
  notes:
    - text: No hosting costs, everything runs locally
`;

export class ExampleInsertion {
  constructor(private readonly text: string) {}

  /**
   * The canvas with the example's stickies and block notes after its own; everything else stays. A
   * blank text becomes the example; a text that is no canvas comes back as it is, since inserting
   * would lose what it holds.
   */
  result(): string {
    if (this.text.trim() === "") return EXAMPLE_TEXT;
    const { document, diagnostics } = parseText(this.text);
    if (diagnostics.some((diagnostic) => diagnostic.severity === "error")) return this.text;
    const example = BusinessModelCanvas.of(parseText(EXAMPLE_TEXT).document);
    let canvas = BusinessModelCanvas.of(document);
    for (const blockId of METHOD_ORDER) {
      for (const sticky of example.stickiesIn(blockId))
        canvas = canvas.withStickyAdded(blockId, sticky);
      const notes = example.notesAt({ kind: "block", blockId });
      if (notes.length > 0) {
        const scope = { kind: "block", blockId } as const;
        canvas = canvas.withNotesAt(scope, [...canvas.notesAt(scope), ...notes]);
      }
    }
    return serializeText(canvas.document);
  }
}

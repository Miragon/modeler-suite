import type { CustomBlockConfiguration, Worker } from "@notionhq/workers";

/** Where Notion gets the block's frontend: built from a project, or an already built folder. */
export type BoardBlockSource =
  | { type: "project"; path: string; command: string; output: string }
  | { type: "static"; path: string };

/**
 * Declares the Event Storming board block on `worker`. The dev shell builds it from its Vite
 * project; a deploy uploads the bundle built in the suite, as Notion's cloud build cannot install
 * the suite's workspace packages.
 */
export function declareBoardBlock(worker: Worker, source: BoardBlockSource): void {
  const declaration: CustomBlockConfiguration = {
    ...source,
    name: "Event Storming board",
    description: "Model an Event Storming board on a canvas. The board is kept as .storm text.",
    icon: { type: "emoji", emoji: "🟧" },
    slashCommand: "event-storming",
    version: 1,
    dataSources: {
      boards: {
        name: "Event Storming boards",
        description: "One row per board: its name and its .storm text.",
        properties: {
          name: { name: "Name", type: "title" },
          source: {
            name: "Board (.storm)",
            description: "The board as .storm text, written by the block on every change.",
            type: "rich_text",
          },
        },
      },
    },
    grants: [
      { action: "page.read", resource: ["data_source:boards", "containing_page"] },
      { action: "page.insert", resource: "data_source:boards" },
      { action: "page.update", resource: "data_source:boards" },
    ],
  };
  worker.customBlock("eventStormingBoard", declaration);
}

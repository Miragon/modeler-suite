import { Worker } from "@notionhq/workers";

const worker = new Worker();
export default worker;

worker.customBlock("eventStormingBoard", {
  name: "Event Storming board",
  description: "Model an Event Storming board on a canvas. The board is kept as .storm text.",
  icon: { type: "emoji", emoji: "🟧" },
  path: "./blocks/board",
  command: "npx vite build",
  output: "dist",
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
});

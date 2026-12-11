import { Worker } from "@notionhq/workers";
import { declareBoardBlock } from "./board-block.js";

const worker = new Worker();
export default worker;

declareBoardBlock(worker, {
  type: "project",
  path: "./blocks/board",
  command: "npx vite build",
  output: "dist",
});

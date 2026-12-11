import api from "@forge/api";
import { outlineBoard } from "./board-text.js";
import { confluenceBoards } from "./confluence-boards.js";

/**
 * The app's MCP tools (`rovo:mcp`): an agent lists the Event Storming boards it may read and takes
 * a board's `.storm` text into its repository. Confluence's permissions apply, as the tools read as
 * the user the agent acts for.
 */
interface ListInput {
  spaceKey?: string;
}

interface GetInput {
  boardId?: string;
}

export async function listBoards(payload: ListInput): Promise<string> {
  const boards = confluenceBoards(api.asUser());
  const spaceId = payload.spaceKey ? await boards.spaceIdOf(payload.spaceKey) : undefined;
  if (payload.spaceKey && !spaceId) return `No space with the key ${payload.spaceKey}.`;
  const found = await boards.list(spaceId);
  if (found.length === 0) return "No Event Storming boards found.";
  return found.map((board) => `${board.id}\t${board.title}\t(space ${board.spaceId})`).join("\n");
}

export async function getBoard(payload: GetInput): Promise<string> {
  if (!payload.boardId) return "Give the boardId of a board, as listEventStormingBoards names it.";
  const board = await confluenceBoards(api.asUser()).read(payload.boardId);
  const outline = outlineBoard(board.text);
  return [
    `# ${board.title} (Event Storming board ${board.id}, version ${board.version})`,
    board.url ? `Open in Confluence: ${board.url}` : "",
    "",
    "## The board as .storm text (Miragon's Event Storming DSL; save it as <name>.storm)",
    "```storm",
    board.text.trimEnd(),
    "```",
    "",
    "## Aggregates",
    ...outline.aggregates.map(
      (aggregate) =>
        `- ${aggregate.name}: commands ${aggregate.commands.join(", ") || "none"}; events ${aggregate.events.join(", ") || "none"}`,
    ),
  ]
    .filter((line, index, lines) => line !== "" || lines[index - 1] !== "")
    .join("\n");
}

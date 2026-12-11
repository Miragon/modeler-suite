import api, { assumeTrustedRoute, type RequestInit as ForgeRequestInit } from "@forge/api";
import { parseDSLWithDiagnostics } from "@miragon/event-storming-dsl";
import { mergeStormText } from "@miragon/event-storming-renderer";
import { saveFromAgent, type AgentSaveResult } from "../../src/agent-save.js";
import { boardCustomContent } from "../../src/board-custom-content.js";
import { announceVersion } from "./board-channel.js";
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

interface SaveInput {
  boardId?: string;
  stormText?: string;
  baseVersion?: number | string;
}

/** The board's custom content, read and written as the user the agent acts for. */
function userBoardStore(boardId: string) {
  return boardCustomContent(
    {
      requestConfluence: (path, init) =>
        api
          .asUser()
          .requestConfluence(
            assumeTrustedRoute(path),
            init as ForgeRequestInit,
          ) as unknown as Promise<Response>,
    },
    boardId,
  );
}

const parserFindings = (text: string): string[] =>
  parseDSLWithDiagnostics(text).diagnostics.map(
    (finding) => `line ${finding.line}: ${finding.message} (${finding.text})`,
  );

function describeSave(boardId: string, result: AgentSaveResult): string {
  switch (result.kind) {
    case "saved":
      return result.merged
        ? `Saved board ${boardId} as version ${result.version}, merged with the changes made since your base version.`
        : `Saved board ${boardId} as version ${result.version}.`;
    case "invalid":
      return [
        "Nothing was saved: the .storm text has findings. Fix them and save again.",
        ...result.findings,
      ].join("\n");
    case "conflict":
      return [
        `Nothing was saved. ${result.reason}`,
        `Apply your change again to version ${result.version} below and save with baseVersion ${result.version}.`,
        "```storm",
        result.text.trimEnd(),
        "```",
      ].join("\n");
  }
}

export async function listBoards(payload: ListInput): Promise<string> {
  const boards = confluenceBoards(api.asUser());
  const spaceId = payload.spaceKey ? await boards.spaceIdOf(payload.spaceKey) : undefined;
  if (payload.spaceKey && !spaceId) return `No space with the key ${payload.spaceKey}.`;
  const found = await boards.list(spaceId);
  if (found.length === 0) return "No Event Storming boards found.";
  return found.map((board) => `${board.id}\t${board.title}\t(space ${board.spaceId})`).join("\n");
}

export async function saveBoard(payload: SaveInput): Promise<string> {
  const baseVersion = Number(payload.baseVersion);
  if (!payload.boardId || payload.stormText === undefined || !Number.isInteger(baseVersion)) {
    return "Give boardId, stormText and baseVersion: the version getEventStormingBoard returned.";
  }
  const result = await saveFromAgent(
    { store: userBoardStore(payload.boardId), merge: mergeStormText, findings: parserFindings },
    payload.stormText,
    baseVersion,
  );
  if (result.kind === "saved") await announceVersion(payload.boardId, result.version);
  return describeSave(payload.boardId, result);
}

export async function getBoard(payload: GetInput): Promise<string> {
  if (!payload.boardId) return "Give the boardId of a board, as listEventStormingBoards names it.";
  const board = await confluenceBoards(api.asUser()).read(payload.boardId);
  const outline = outlineBoard(board.text);
  return [
    `# ${board.title} (Event Storming board ${board.id}, version ${board.version})`,
    `To change the board, save the edited text with baseVersion ${board.version}.`,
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

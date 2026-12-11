import { publishGlobal } from "@forge/realtime";
import { boardChannel } from "../../src/board-channel.js";

/**
 * Tells the board's open copies about a version an agent saved. Only the version number travels on
 * the board's channel, so the open boards read the text themselves, under their user's permissions.
 */
export async function announceVersion(boardId: string, version: number): Promise<void> {
  const result = await publishGlobal(boardChannel(boardId), { version });
  if (result.errors)
    console.warn("event-storming-confluence: realtime publish failed", result.errors);
}

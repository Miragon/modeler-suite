import type { AgentBoardStore } from "./agent-save.js";
import { expectOk, VersionConflictError, type BoardStore } from "./board-store.js";
import type { ConfluenceBridge } from "./confluence-bridge.js";

interface CustomContent {
  id: string;
  type: string;
  status: string;
  title: string;
  spaceId?: string;
  version: { number: number };
  body?: { raw?: { value?: string } };
}

/**
 * Confluence refuses an update on a stale version with HTTP 400, "Version must be incremented …
 * Current Version: [n]" (seen on Confluence Cloud, December 2026), not with the 409 of its docs.
 */
async function isStaleVersion(response: Response): Promise<boolean> {
  if (response.status === 409) return true;
  if (response.status !== 400) return false;
  return /Current Version/i.test(await response.clone().text());
}

/**
 * A board as a custom content of its own, the `.storm` text in its `raw` body. Confluence takes an
 * update only for the next version of the one it knows, so a write on a stale base is refused
 * instead of overwriting a version written in between.
 */
export function boardCustomContent(
  bridge: Pick<ConfluenceBridge, "requestConfluence">,
  contentId: string,
): BoardStore & AgentBoardStore {
  const contentPath = `/wiki/api/v2/custom-content/${encodeURIComponent(contentId)}`;

  async function get(query: string): Promise<CustomContent> {
    const response = await expectOk(
      await bridge.requestConfluence(`${contentPath}?${query}`, {
        headers: { Accept: "application/json" },
      }),
      "read the board",
    );
    return (await response.json()) as CustomContent;
  }

  const stored = (content: CustomContent) => ({
    text: content.body?.raw?.value ?? "",
    version: content.version.number,
  });

  async function canEdit(): Promise<boolean> {
    const response = await expectOk(
      await bridge.requestConfluence(`${contentPath}/operations`, {
        headers: { Accept: "application/json" },
      }),
      "read the board's permissions",
    );
    const { operations = [] } = (await response.json()) as {
      operations?: { operation: string }[];
    };
    return operations.some(({ operation }) => operation === "update");
  }

  return {
    canEdit,
    currentVersion: async () => (await get("include-version=true")).version.number,
    read: async () => stored(await get("body-format=raw")),
    readVersion: async (version: number) =>
      stored(await get(`body-format=raw&version=${encodeURIComponent(version)}`)),
    async write(text, baseVersion) {
      const current = await get("include-version=true");
      const response = await bridge.requestConfluence(contentPath, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          id: current.id,
          type: current.type,
          status: current.status,
          title: current.title,
          spaceId: current.spaceId,
          body: { representation: "raw", value: text },
          version: { number: baseVersion + 1, message: "Saved by the Event Storming board" },
        }),
      });
      if (await isStaleVersion(response)) throw new VersionConflictError(baseVersion);
      await expectOk(response, "save the board");
      return ((await response.json()) as CustomContent).version.number;
    },
  };
}

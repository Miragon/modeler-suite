import type api from "@forge/api";
import { getAppContext, route } from "@forge/api";

const MODULE_KEY = "event-storming-board";

export interface StoredBoardContent {
  readonly id: string;
  readonly title: string;
  readonly spaceId: string;
  readonly version: number;
  readonly text: string;
  /** The board's address in Confluence, when Confluence names it. */
  readonly url: string | undefined;
}

interface CustomContentResponse {
  id: string;
  title: string;
  spaceId: string;
  version: { number: number };
  body?: { raw?: { value?: string } };
  _links?: { webui?: string; base?: string };
}

type Requester = ReturnType<typeof api.asUser> | ReturnType<typeof api.asApp>;

interface ConfluenceResponse {
  readonly ok: boolean;
  readonly status: number;
  text(): Promise<string>;
  json(): Promise<unknown>;
}

/** The custom content type of this app's boards: `forge:<app>:<environment>:<module>`. */
function boardType(): string {
  const { appAri, environmentAri } = getAppContext();
  return `forge:${appAri.appId}:${environmentAri.environmentId}:${MODULE_KEY}`;
}

async function json<T>(response: ConfluenceResponse, action: string): Promise<T> {
  if (!response.ok) {
    throw new Error(
      `Confluence refused to ${action} (HTTP ${response.status}): ${await response.text()}`,
    );
  }
  return (await response.json()) as T;
}

/** Boards read as the user who asks (an agent's user), or as the app (a page export). */
export function confluenceBoards(requester: Requester) {
  return {
    async list(spaceId?: string): Promise<{ id: string; title: string; spaceId: string }[]> {
      const type = boardType();
      const path = spaceId
        ? route`/wiki/api/v2/custom-content?type=${type}&space-id=${spaceId}&limit=100`
        : route`/wiki/api/v2/custom-content?type=${type}&limit=100`;
      const { results } = await json<{ results: CustomContentResponse[] }>(
        await requester.requestConfluence(path),
        "list the boards",
      );
      return results.map(({ id, title, spaceId: space }) => ({ id, title, spaceId: space }));
    },
    async spaceIdOf(spaceKey: string): Promise<string | undefined> {
      const { results } = await json<{ results: { id: string }[] }>(
        await requester.requestConfluence(route`/wiki/api/v2/spaces?keys=${spaceKey}`),
        "find the space",
      );
      return results[0]?.id;
    },
    async read(boardId: string): Promise<StoredBoardContent> {
      const content = await json<CustomContentResponse>(
        await requester.requestConfluence(
          route`/wiki/api/v2/custom-content/${boardId}?body-format=raw`,
        ),
        "read the board",
      );
      const { webui, base } = content._links ?? {};
      return {
        id: content.id,
        title: content.title,
        spaceId: content.spaceId,
        version: content.version.number,
        text: content.body?.raw?.value ?? "",
        url: webui ? `${base ?? ""}${webui}` : undefined,
      };
    },
  };
}

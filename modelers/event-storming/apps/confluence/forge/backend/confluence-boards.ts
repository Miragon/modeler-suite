import type api from "@forge/api";
import { assumeTrustedRoute, getAppContext, route } from "@forge/api";
import { BOARD_PREVIEW_FILE_NAME } from "../../src/board-preview.js";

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
  arrayBuffer(): Promise<ArrayBuffer>;
}

/** The board's picture, ready for an ADF `media` node. */
export interface BoardPicture {
  readonly dataUrl: string;
  /** The picture is rendered at twice its size; these are the CSS pixels to show it in. */
  readonly width: number;
  readonly height: number;
}

/** A PNG's size from its IHDR chunk, which always follows the 8-byte signature. */
function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = new DataView(png.buffer, png.byteOffset, png.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

function base64(bytes: Uint8Array): string {
  let binary = "";
  for (let offset = 0; offset < bytes.length; offset += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
  }
  return btoa(binary);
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
    /** The picture the board keeps for exports, or nothing when it has none yet. */
    async picture(boardId: string): Promise<BoardPicture | undefined> {
      const { results } = await json<{ results: { id: string }[] }>(
        await requester.requestConfluence(
          route`/wiki/api/v2/custom-content/${boardId}/attachments?filename=${BOARD_PREVIEW_FILE_NAME}`,
        ),
        "find the board's picture",
      );
      const attachment = results[0];
      if (!attachment) return undefined;
      const download = await requester.requestConfluence(
        assumeTrustedRoute(
          `/wiki/rest/api/content/${encodeURIComponent(boardId)}/child/attachment/${encodeURIComponent(attachment.id)}/download`,
        ),
      );
      if (!download.ok)
        throw new Error(`Confluence refused the board's picture (HTTP ${download.status})`);
      const png = new Uint8Array(await download.arrayBuffer());
      const { width, height } = pngSize(png);
      return {
        dataUrl: `data:image/png;base64,${base64(png)}`,
        width: Math.round(width / 2),
        height: Math.round(height / 2),
      };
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

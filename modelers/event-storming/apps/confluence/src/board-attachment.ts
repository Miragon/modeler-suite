import { expectOk, type BoardStore, type StoredBoard, type WrittenBoard } from "./board-store.js";
import type { ConfluenceBridge, MacroLocation } from "./confluence-bridge.js";

/** `GET /wiki/api/v2/pages/{id}/attachments`; v1's listing is gone (HTTP 410) on Confluence Cloud. */
interface AttachmentListing {
  results: { id: string; downloadLink: string; version: { number: number } }[];
}

interface UploadResult {
  results: { version: { number: number } }[];
}

/** One file per macro, so two boards on one page stay apart; the name is the macro's id. */
export function boardFileName(location: MacroLocation): string {
  return `event-storming-${location.macroId.replace(/[^A-Za-z0-9_-]/g, "")}.storm`;
}

/**
 * The listing's `downloadLink` for exactly `version`: without the parameter Confluence may answer a
 * download right after an upload with the previous content, and a merge on that would drop the
 * upload.
 */
function versionedDownload(downloadLink: string, version: number): string {
  const url = new URL(downloadLink, "https://confluence.invalid");
  url.searchParams.set("version", String(version));
  return `/wiki${url.pathname}${url.search}`;
}

/**
 * The `.storm` attachment of one page. Confluence has no conditional upload, but it numbers an
 * attachment's versions without gaps: an upload that did not get the next number to its base landed
 * on a version written in between, which the listing did not show yet. `write` reports that one.
 */
export function boardAttachment(
  bridge: ConfluenceBridge,
  pageId: string,
  fileName: string,
): BoardStore {
  const page = encodeURIComponent(pageId);
  /** Confluence's v2 API has no upload yet, so uploads still go to v1. */
  const uploadPath = `/wiki/rest/api/content/${page}/child/attachment`;

  async function find(): Promise<{ downloadLink: string; version: number } | undefined> {
    const response = await expectOk(
      await bridge.requestConfluence(
        `/wiki/api/v2/pages/${page}/attachments?filename=${encodeURIComponent(fileName)}`,
        { headers: { Accept: "application/json" } },
      ),
      "list the page's attachments",
    );
    const [attachment] = ((await response.json()) as AttachmentListing).results;
    return (
      attachment && { downloadLink: attachment.downloadLink, version: attachment.version.number }
    );
  }

  async function download(downloadLink: string, version: number): Promise<StoredBoard> {
    const response = await expectOk(
      await bridge.requestConfluence(versionedDownload(downloadLink, version)),
      `download version ${version} of ${fileName}`,
    );
    return { text: await response.text(), version };
  }

  return {
    currentVersion: async () => (await find())?.version ?? 0,
    async read() {
      const attachment = await find();
      return attachment
        ? download(attachment.downloadLink, attachment.version)
        : { text: "", version: 0 };
    },
    async write(text, baseVersion): Promise<WrittenBoard> {
      const form = new FormData();
      form.append("file", new Blob([text], { type: "text/plain" }), fileName);
      form.append("minorEdit", "true");
      form.append("comment", "Saved by the Event Storming board");
      const response = await expectOk(
        await bridge.requestConfluence(uploadPath, {
          method: "PUT",
          headers: { "X-Atlassian-Token": "nocheck", Accept: "application/json" },
          body: form,
        }),
        `upload ${fileName}`,
      );
      const [uploaded] = ((await response.json()) as UploadResult).results;
      if (!uploaded) throw new Error(`Confluence answered the upload of ${fileName} without it`);
      const version = uploaded.version.number;
      if (version === baseVersion + 1) return { version };
      const attachment = await find();
      if (!attachment) return { version };
      return { version, overwritten: await download(attachment.downloadLink, version - 1) };
    },
  };
}

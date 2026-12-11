import { BOARD_PREVIEW_FILE_NAME, type BoardPreviewStore } from "./board-preview.js";
import { expectOk } from "./board-store.js";
import type { ConfluenceBridge } from "./confluence-bridge.js";

/**
 * The board's picture as an attachment of its custom content. Confluence's v2 API has no upload;
 * v1's `PUT …/child/attachment` adds the file or a new version of it, by its name.
 */
export function boardPreviewAttachment(
  bridge: Pick<ConfluenceBridge, "requestConfluence">,
  contentId: string,
): BoardPreviewStore {
  return {
    async upload(png) {
      const form = new FormData();
      form.append("file", png, BOARD_PREVIEW_FILE_NAME);
      form.append("minorEdit", "true");
      form.append("comment", "The board's picture for page exports");
      await expectOk(
        await bridge.requestConfluence(
          `/wiki/rest/api/content/${encodeURIComponent(contentId)}/child/attachment`,
          {
            method: "PUT",
            headers: { "X-Atlassian-Token": "nocheck", Accept: "application/json" },
            body: form,
          },
        ),
        "save the board's picture",
      );
    },
  };
}

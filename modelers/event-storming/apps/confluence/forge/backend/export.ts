import api from "@forge/api";
import { outlineBoard } from "./board-text.js";
import { confluenceBoards, type BoardPicture } from "./confluence-boards.js";

/**
 * The embedded board in a page's PDF and Word export and in the page history. The export cannot
 * run the canvas: it shows the picture the board keeps of itself (rendered in the browser after
 * its saves), then what the board says as text, its timeline and aggregates. It reads as the app,
 * since an export may run without a user.
 */
interface ExportPayload {
  exportType?: string;
  [key: string]: unknown;
}

/** The board the macro embeds: its config's `contentId`, wherever the export payload carries it. */
function configuredBoardId(value: unknown, depth = 0): string | undefined {
  if (typeof value !== "object" || value === null || depth > 6) return undefined;
  const record = value as Record<string, unknown>;
  const config = record.config as { contentId?: unknown } | undefined;
  if (typeof config?.contentId === "string") return config.contentId;
  for (const child of Object.values(record)) {
    const found = configuredBoardId(child, depth + 1);
    if (found) return found;
  }
  return undefined;
}

type AdfNode = Record<string, unknown>;

const text = (value: string, href?: string): AdfNode =>
  href
    ? { type: "text", text: value, marks: [{ type: "link", attrs: { href } }] }
    : { type: "text", text: value };
const paragraph = (...content: AdfNode[]): AdfNode => ({ type: "paragraph", content });
const heading = (level: number, value: string, href?: string): AdfNode => ({
  type: "heading",
  attrs: { level },
  content: [text(value, href)],
});
const bulletList = (items: readonly string[]): AdfNode => ({
  type: "bulletList",
  content: items.map((item) => ({ type: "listItem", content: [paragraph(text(item))] })),
});
const doc = (...content: AdfNode[]): AdfNode => ({ type: "doc", version: 1, content });
/** Confluence's exports take a picture as a `data:` URL in an external media node. */
const picture = ({ dataUrl, width, height }: BoardPicture): AdfNode => ({
  type: "mediaSingle",
  attrs: { layout: "center" },
  content: [{ type: "media", attrs: { type: "external", url: dataUrl, width, height } }],
});

const MAX_TIMELINE = 200;

export async function adfExport(payload: ExportPayload): Promise<AdfNode> {
  const contentId = configuredBoardId(payload);
  if (!contentId) return doc(paragraph(text("Event Storming board: no board chosen yet.")));
  try {
    const boards = confluenceBoards(api.asApp());
    const [board, boardPicture] = await Promise.all([
      boards.read(contentId),
      boards.picture(contentId).catch((error: unknown) => {
        console.warn("event-storming-confluence: no picture for the export", error);
        return undefined;
      }),
    ]);
    const outline = outlineBoard(board.text);
    const timeline = outline.timeline.slice(0, MAX_TIMELINE);
    return doc(
      heading(3, `Event Storming board: ${board.title}`, board.url),
      ...(boardPicture ? [picture(boardPicture)] : []),
      ...(timeline.length > 0
        ? [heading(4, "Timeline"), bulletList(timeline)]
        : [paragraph(text("The board is empty."))]),
      ...(outline.timeline.length > MAX_TIMELINE
        ? [paragraph(text(`… and ${outline.timeline.length - MAX_TIMELINE} more stickies.`))]
        : []),
      ...(outline.aggregates.length > 0
        ? [
            heading(4, "Aggregates"),
            bulletList(
              outline.aggregates.map(
                (aggregate) =>
                  `${aggregate.name}: ${[...aggregate.commands, ...aggregate.events].join(", ") || "no commands or events yet"}`,
              ),
            ),
          ]
        : []),
    );
  } catch (error) {
    console.error("event-storming-confluence: export failed", error);
    return doc(paragraph(text("Event Storming board (could not be read for the export).")));
  }
}

import { getContainingPage, type NotionRichTextItem } from "@notionhq/custom-blocks";
import { NotionDataSource } from "@notionhq/custom-blocks/data-sources";
import {
  createPage,
  type NotionPage,
  type NotionPagePropertyValue,
} from "@notionhq/custom-blocks/pages";

const BOARDS = NotionDataSource.fromKey("boards");
const SOURCE_KEY = "source";
const NEW_BOARD_NAME = "Event Storming board";
/** Notion keeps at most 2,000 characters in one rich text segment. */
const RICH_TEXT_SEGMENT_LENGTH = 1900;

/** The database row that holds one board as `.storm` text in its `source` property. */
export interface BoardRow {
  /** Calls `onText` with the row's text now and after every change in Notion; returns the stop function. */
  subscribe(onText: (text: string) => void, onError: (message: string) => void): () => void;
  write(text: string): Promise<void>;
}

/** A segment Notion sent carries `plainText`; one the block wrote comes back with `text.content` only. */
function segmentText(segment: NotionRichTextItem): string {
  if (segment.plainText !== undefined) return segment.plainText;
  const { text } = segment;
  return typeof text === "object" &&
    text !== null &&
    "content" in text &&
    typeof text.content === "string"
    ? text.content
    : "";
}

function textOf(property: NotionPagePropertyValue | null): string {
  if (property?.type !== "rich_text" || property.restricted) return "";
  return property.richText.map(segmentText).join("");
}

function segmentsOf(text: string): { type: "text"; text: { content: string } }[] {
  const segments = [];
  for (let start = 0; start < text.length; start += RICH_TEXT_SEGMENT_LENGTH) {
    segments.push({
      type: "text" as const,
      text: { content: text.slice(start, start + RICH_TEXT_SEGMENT_LENGTH) },
    });
  }
  return segments;
}

function boardRow(page: NotionPage): BoardRow {
  return {
    subscribe: (onText, onError) =>
      page.subscribe({
        onSnapshot: (data) => onText(textOf(data.getPropertyByKey(SOURCE_KEY))),
        onError: (error) => onError(error.message),
      }),
    async write(text) {
      const result = await page.updateByKey({
        dataSource: BOARDS,
        properties: { [SOURCE_KEY]: { type: "rich_text", richText: segmentsOf(text) } },
      });
      if (result.status === "error") throw new Error(result.error.message);
    },
  };
}

async function containingBoardsRow(): Promise<NotionPage | undefined> {
  const containing = await getContainingPage();
  if (containing.status !== "success" || containing.type !== "page") return undefined;
  const snapshot = await containing.page.get();
  if (snapshot.status !== "success") return undefined;
  const { parent } = snapshot.data;
  return parent.type === "data_source_key" && parent.dataSourceKey === "boards"
    ? containing.page
    : undefined;
}

function firstBoardsRow(): Promise<NotionPage | undefined> {
  return new Promise((resolve, reject) => {
    let stop: (() => void) | undefined;
    let settled = false;
    const settle = (row: NotionPage | undefined, error?: Error): void => {
      if (settled) return;
      settled = true;
      queueMicrotask(() => stop?.());
      if (error) reject(error);
      else resolve(row);
    };
    stop = BOARDS.createQuery().subscribe({
      limit: 1,
      onSnapshot: (snapshot) => {
        if (snapshot.status === "success") settle(snapshot.items[0]?.page);
        else if (snapshot.status === "error") settle(undefined, new Error(snapshot.error.message));
      },
    });
  });
}

async function newBoardsRow(): Promise<NotionPage> {
  const created = await createPage({
    parent: BOARDS,
    properties: {
      name: { type: "title", title: [{ type: "text", text: { content: NEW_BOARD_NAME } }] },
    },
  });
  if (created.status === "error") throw new Error(created.error.message);
  return created.page;
}

/**
 * The row this block edits: the page the block sits on when that page is a row of the bound
 * boards database (an inline block or a layout module on a board's page), otherwise the first row
 * of that database, or a new one when it is empty (the dev shell, a block on another page).
 */
export async function resolveBoardRow(): Promise<BoardRow> {
  const row = (await containingBoardsRow()) ?? (await firstBoardsRow()) ?? (await newBoardsRow());
  return boardRow(row);
}

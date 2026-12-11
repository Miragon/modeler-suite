import { requestConfluence } from "@forge/bridge";
import { withExampleInserted } from "event-storming-ide-editor/examples";

declare const __APP_ID__: string;

export interface BoardSummary {
  readonly id: string;
  readonly title: string;
}

const MODULE_KEY = "event-storming-board";

async function confluenceJson<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await requestConfluence(path, init);
  if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  return (await response.json()) as T;
}

/** The Event Storming boards of one space, as custom content of this app. */
export function spaceBoards(environmentId: string, spaceId: string) {
  const type = `forge:${__APP_ID__}:${environmentId}:${MODULE_KEY}`;
  return {
    async list(): Promise<BoardSummary[]> {
      const query = new URLSearchParams({ type, "space-id": spaceId, limit: "100" });
      const { results } = await confluenceJson<{ results: BoardSummary[] }>(
        `/wiki/api/v2/custom-content?${query}`,
      );
      return results.map(({ id, title }) => ({ id, title }));
    },
    /** Creates a board with the example in it, as the empty board's hint would insert it. */
    async create(title: string): Promise<BoardSummary> {
      const created = await confluenceJson<BoardSummary>("/wiki/api/v2/custom-content", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          type,
          spaceId,
          title,
          body: { representation: "raw", value: withExampleInserted("") },
        }),
      });
      return { id: created.id, title: created.title };
    },
  };
}

/** The list and the "New board" form both board pages show; `onChoose` says what a pick does. */
export async function renderBoardChooser(
  boards: ReturnType<typeof spaceBoards>,
  onChoose: (board: BoardSummary) => void | Promise<void>,
): Promise<void> {
  const list = document.getElementById("boards") as HTMLUListElement;
  const form = document.getElementById("new-board") as HTMLFormElement;
  const titleInput = document.getElementById("title") as HTMLInputElement;
  const status = document.getElementById("status") as HTMLParagraphElement;

  const results = await boards.list();
  list.replaceChildren(
    ...results.map((board) => {
      const item = document.createElement("li");
      const choose = document.createElement("button");
      choose.type = "button";
      choose.textContent = board.title;
      choose.addEventListener("click", () => void onChoose(board));
      item.append(choose);
      return item;
    }),
  );
  status.textContent = results.length === 0 ? "No boards in this space yet." : "";

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const title = titleInput.value.trim();
    if (!title) return;
    status.textContent = "Creating the board…";
    try {
      await onChoose(await boards.create(title));
    } catch (error) {
      status.textContent = `Couldn't create the board. ${String(error)}`;
    }
  });
}

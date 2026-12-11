import "@fontsource-variable/geist/wght.css";
import { requestConfluence, view } from "@forge/bridge";
import { renderBoardChooser, spaceBoards } from "./board-list.js";

/** The macro's settings: pick a board of the page's space, or create one, and embed it. */
interface MacroConfigContext {
  environmentId: string;
  extension: { space?: { id?: string }; content?: { id?: string } };
}

const context = (await view.getContext()) as unknown as MacroConfigContext;

async function pageSpaceId(): Promise<string> {
  if (context.extension.space?.id) return context.extension.space.id;
  const response = await requestConfluence(`/wiki/api/v2/pages/${context.extension.content?.id}`);
  return ((await response.json()) as { spaceId: string }).spaceId;
}

await view.theme.enable();
await renderBoardChooser(spaceBoards(context.environmentId, await pageSpaceId()), (board) =>
  view.submit({ config: { contentId: board.id, title: board.title } }),
);

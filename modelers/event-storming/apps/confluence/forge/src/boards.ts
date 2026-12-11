import "@fontsource-variable/geist/wght.css";
import { router, view } from "@forge/bridge";
import { renderBoardChooser, spaceBoards } from "./board-list.js";

interface SpacePageContext {
  environmentId: string;
  extension: { space: { id: string } };
}

const context = (await view.getContext()) as unknown as SpacePageContext;
await view.theme.enable();
await renderBoardChooser(spaceBoards(context.environmentId, context.extension.space.id), (board) =>
  router.navigate({ target: "contentView", contentId: board.id }),
);

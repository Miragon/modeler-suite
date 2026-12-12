import "@fontsource-variable/geist/wght.css";
import { router, view } from "@forge/bridge";
import {
  ConfluenceSpaces,
  CustomContentModels,
  renderModelChooser,
  type ConfluenceNotation,
} from "@miragon/modeler-confluence";
import { contentTypeOf, forgeClient } from "./forge-browser.js";

interface PageContext {
  environmentId: string;
  extension: { space?: { id?: string }; content?: { id?: string } };
}

/** The space where a model is created: the space page's own, or the macro's page's space. */
async function spaceIdOf(context: PageContext): Promise<string> {
  if (context.extension.space?.id) return context.extension.space.id;
  const pageId = context.extension.content?.id;
  if (!pageId) throw new Error("The page context names no space and no page");
  return new ConfluenceSpaces(forgeClient).idOfPage(pageId);
}

/**
 * A notation's models in a space, with a form for a new one: the space page opens the chosen
 * model, the macro's settings embed it (`place`).
 */
export async function startModelsPage(
  notation: ConfluenceNotation,
  place: "space page" | "macro settings",
): Promise<void> {
  const context = (await view.getContext()) as unknown as PageContext;
  await view.theme.enable();
  document.title = notation.name;
  const label = document.getElementById("new-label");
  if (label) label.textContent = `New ${notation.name}`;
  await renderModelChooser({
    models: new CustomContentModels(forgeClient, contentTypeOf(notation, context.environmentId)),
    spaceId: await spaceIdOf(context),
    exampleText: notation.exampleText,
    onChoose: (model) =>
      place === "space page"
        ? router.navigate({ target: "contentView", contentId: model.id.value })
        : view.submit({ config: { contentId: model.id.value, title: model.title } }),
  });
}

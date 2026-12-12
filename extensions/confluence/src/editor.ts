import { Modal, view } from "@forge/bridge";
import {
  CustomContentModel,
  ModelId,
  PictureAttachment,
  mountModel,
  type ConfluenceNotation,
} from "@miragon/modeler-confluence";
import type { IdeCollaborativeModeler, IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import { forgeChannel, forgeClient, forgeFlags } from "./forge-browser.js";

/** The Custom UI resource of this notation's editor, which the macro's modal opens again. */
declare const __EDITOR_RESOURCE__: string;

/**
 * One editor, three places: the model's own view (custom content), the macro that embeds a model in
 * a page (its settings hold the model's id), and the macro's full screen modal.
 */
interface EditorContext {
  extension?: {
    type?: string;
    content?: { id?: string };
    config?: { contentId?: string };
    modal?: { contentId?: string };
  };
}

/** The frame's place, and the model it shows, from Forge's context. */
function placeOf(context: EditorContext) {
  const inModal = context.extension?.modal !== undefined;
  const inMacro = context.extension?.type === "macro";
  const contentId = inModal
    ? context.extension?.modal?.contentId
    : inMacro
      ? context.extension?.config?.contentId
      : context.extension?.content?.id;
  return { inModal, inMacro, contentId };
}

function showMissingModel(notation: ConfluenceNotation): void {
  document.getElementById("app")?.replaceWith(
    Object.assign(document.createElement("p"), {
      className: "macro-hint",
      textContent: `Choose a ${notation.name} in this macro's settings (the pencil while you edit the page).`,
    }),
  );
}

/** Starts a notation's editor in a Forge frame. */
export async function startEditor<M extends IdeCollaborativeModeler>(confluenceEditor: {
  notation: ConfluenceNotation;
  editor: IdeEditorDefinition<M>;
}): Promise<void> {
  const { notation } = confluenceEditor;
  const { inModal, inMacro, contentId } = placeOf((await view.getContext()) as EditorContext);
  await view.theme.enable();
  if (!contentId) {
    if (!inMacro) throw new Error("The editor's context has no content id");
    showMissingModel(notation);
    return;
  }
  document.documentElement.dataset["macroMode"] = inModal
    ? "fullscreen"
    : inMacro
      ? "macro"
      : "content";
  /** The content area has no height of its own for a frame that is as high as its content. */
  document.documentElement.style.setProperty(
    "--model-content-height",
    `${Math.max(480, window.screen.availHeight - 220)}px`,
  );
  const id = ModelId.of(contentId);
  mountModel({
    ...confluenceEditor,
    repository: new CustomContentModel(forgeClient, id),
    pictures: new PictureAttachment(forgeClient, id),
    channel: forgeChannel(id),
    flags: forgeFlags(notation.name),
    /** In a page the model can open larger; its own view fills the content area already. */
    fullScreen:
      inMacro || inModal
        ? (flush) => ({
            active: inModal,
            toggle: inModal
              ? async () => {
                  await flush();
                  await view.close();
                }
              : () =>
                  void new Modal({
                    resource: __EDITOR_RESOURCE__,
                    size: "max",
                    closeOnEscape: false,
                    context: { contentId },
                  }).open(),
          })
        : undefined,
  });
}

import { Modal, router, view } from "@forge/bridge";
import {
  CustomContentModel,
  ModelFrame,
  ModelId,
  PictureAttachment,
  type ConfluenceEditor,
  type ConfluenceEditorFactory,
} from "@miragon/modeler-confluence";
import type { IdeCollaborativeModeler } from "@miragon/modeler-shell/ide";
import { EditorPlace } from "./editor-place.js";
import { ForgeBrowser, ForgeFlags, ForgeRealtimeChannel } from "./forge-browser.js";

/** The Custom UI entry of this notation's editor, which the macro's modal opens again. */
declare const __EDITOR_RESOURCE__: string;

/**
 * A notation's editor in a Forge frame: the model's own view, a macro, or the macro's modal.
 */
export class ForgeEditor<M extends IdeCollaborativeModeler> {
  readonly #confluenceEditor: ConfluenceEditor<M>;

  constructor(createConfluenceEditor: ConfluenceEditorFactory<M>) {
    this.#confluenceEditor = createConfluenceEditor({
      openExternalLink: (url) => void router.open(url),
    });
  }

  async start(): Promise<void> {
    const place = new EditorPlace(
      (await view.getContext()) as ConstructorParameters<typeof EditorPlace>[0],
    );
    await view.theme.enable();
    if (!place.modelId) {
      if (!place.inMacro) throw new Error("The editor's context has no content id");
      this.#showMissingModel();
      return;
    }
    document.documentElement.dataset["macroMode"] = place.layout;
    /** The content area has no height of its own for a frame that is as high as its content. */
    document.documentElement.style.setProperty(
      "--model-content-height",
      `${Math.max(480, window.screen.availHeight - 220)}px`,
    );
    this.#mount(place, ModelId.of(place.modelId));
  }

  #mount(place: EditorPlace, id: ModelId): void {
    const { client } = new ForgeBrowser();
    const { notation, editor } = this.#confluenceEditor;
    ModelFrame.mount({
      notation,
      editor,
      repository: new CustomContentModel(client, id),
      pictures: new PictureAttachment(client, id),
      channel: new ForgeRealtimeChannel(id),
      flags: new ForgeFlags(notation.name),
      fullScreen: place.offersFullScreen
        ? (flush) => ({
            active: place.inModal,
            toggle: place.inModal
              ? async () => {
                  await flush();
                  await view.close();
                }
              : () =>
                  void new Modal({
                    resource: __EDITOR_RESOURCE__,
                    size: "max",
                    closeOnEscape: false,
                    context: { contentId: id.value },
                  }).open(),
          })
        : undefined,
    });
  }

  #showMissingModel(): void {
    document.getElementById("app")?.replaceWith(
      Object.assign(document.createElement("p"), {
        className: "macro-hint",
        textContent: `No ${this.#confluenceEditor.notation.name} chosen yet: choose one in this macro's settings (the pencil while you edit the page).`,
      }),
    );
  }
}

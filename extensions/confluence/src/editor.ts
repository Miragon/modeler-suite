import { Modal, router, view } from "@forge/bridge";
import {
  CustomContentModel,
  CustomContentModels,
  ModelFrame,
  ModelId,
  PictureAttachment,
  type ConfluenceClient,
  type ConfluenceEditor,
  type ConfluenceEditorFactory,
} from "@miragon/modeler-confluence";
import type { IdeCollaborativeModeler } from "@miragon/modeler-shell/ide";
import { EditorPlace } from "./editor-place.js";
import { ForgeBrowser, ForgeFlags, ForgeRealtimeChannel } from "./forge-browser.js";

/** The Custom UI entry of this notation's editor, which the macro's modal opens again. */
declare const __EDITOR_RESOURCE__: string;

/** The model a frame shows, the frame's access to Confluence and the editor mounted on it. */
interface ShownModel<M extends IdeCollaborativeModeler> {
  readonly forge: ForgeBrowser;
  readonly id: ModelId;
  readonly frame: ModelFrame<M>;
}

/**
 * A notation's editor in a Forge frame: the model's own view, a macro, or the macro's modal.
 */
export class ForgeEditor<M extends IdeCollaborativeModeler> {
  readonly #confluenceEditor: ConfluenceEditor<M>;
  readonly #flags: ForgeFlags;
  #shownModel: ShownModel<M> | undefined;

  constructor(createConfluenceEditor: ConfluenceEditorFactory<M>) {
    this.#confluenceEditor = createConfluenceEditor({
      openExternalLink: (url) => void router.open(url),
      openModelTitled: (title) => this.#openModelTitled(title),
      // The flags take the notation's name, which only the editor created here knows.
      flags: { show: (...flag) => this.#flags.show(...flag) },
    });
    this.#flags = new ForgeFlags(this.#confluenceEditor.notation.name);
  }

  async start(): Promise<void> {
    const context = await view.getContext();
    const place = new EditorPlace(context as ConstructorParameters<typeof EditorPlace>[0]);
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
    const forge = new ForgeBrowser(context.environmentId);
    const id = ModelId.of(place.modelId);
    this.#shownModel = { forge, id, frame: this.#mount(place, forge.client, id) };
  }

  #mount(place: EditorPlace, client: ConfluenceClient, id: ModelId): ModelFrame<M> {
    const { notation, editor } = this.#confluenceEditor;
    return ModelFrame.mount({
      notation,
      editor,
      repository: new CustomContentModel(client, id),
      pictures: new PictureAttachment(client, id),
      channel: new ForgeRealtimeChannel(id),
      flags: this.#flags,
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

  async #openModelTitled(title: string): Promise<boolean> {
    if (!this.#shownModel) return false;
    const { forge, id, frame } = this.#shownModel;
    const { spaceId } = await new CustomContentModel(forge.client, id).details();
    const models = new CustomContentModels(
      forge.client,
      forge.contentTypeOf(this.#confluenceEditor.notation),
    );
    const model = await models.titled(spaceId, title);
    if (!model) return false;
    await frame.flush();
    await router.navigate({ target: "contentView", contentId: model.id.value });
    return true;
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

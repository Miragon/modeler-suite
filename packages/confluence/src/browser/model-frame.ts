import type { FullScreenOptions } from "@miragon/modeler-shell";
import {
  mountIdeEditor,
  type IdeCollaborativeModeler,
  type IdeEditorDefinition,
  type IdeEditorHandle,
} from "@miragon/modeler-shell/ide";
import type { ConfluenceNotation } from "../core/notation.js";
import { PictureRefresh } from "../core/picture-refresh.js";
import type { ModelChannel, ModelPictures, ModelRepository } from "../core/ports.js";
import { ConfluenceEditorHost } from "./confluence-editor-host.js";
import type { ConfluenceFlags } from "./flags.js";

export interface ModelFrameOptions<M extends IdeCollaborativeModeler> {
  notation: ConfluenceNotation;
  /** The modeler's IDE editor, the same one VS Code and Orca mount. */
  editor: IdeEditorDefinition<M>;
  repository: ModelRepository;
  flags: ConfluenceFlags;
  channel?: ModelChannel | undefined;
  /** Where the model keeps its picture for page exports, rendered once its saves have settled. */
  pictures?: ModelPictures | undefined;
  /** The zoom panel's full screen button; `flush` uploads a pending edit before the modal closes. */
  fullScreen?: ((flush: () => Promise<void>) => FullScreenOptions) | undefined;
}

/**
 * A modeler's editor in a Confluence frame, on its model's repository, keeping its picture.
 */
export class ModelFrame<M extends IdeCollaborativeModeler> {
  readonly editor: IdeEditorHandle<M>;
  readonly #definition: IdeEditorDefinition<M>;

  private constructor(options: ModelFrameOptions<M>) {
    const { notation, pictures } = options;
    this.#definition = options.editor;
    const pictureRefresh = pictures
      ? new PictureRefresh({ pictures, render: () => this.#renderPicture() })
      : undefined;
    const host: ConfluenceEditorHost = new ConfluenceEditorHost({
      repository: options.repository,
      merge: notation.merge,
      flags: options.flags,
      modelName: notation.name,
      channel: options.channel,
      onSaved: pictureRefresh ? () => pictureRefresh.saved() : undefined,
      fullScreen: options.fullScreen?.(() => host.flush()),
    });
    this.editor = mountIdeEditor(host, options.editor);
  }

  static mount<M extends IdeCollaborativeModeler>(options: ModelFrameOptions<M>): ModelFrame<M> {
    return new ModelFrame(options);
  }

  /** The PNG of the editor's own export, the picture page exports show. */
  async #renderPicture(): Promise<Blob> {
    const png = this.#definition.exports?.["png"];
    if (!png) throw new Error(`The ${this.#definition.name} has no PNG export`);
    const { data } = await png.produce(this.editor.modeler);
    return typeof data === "string" ? new Blob([data], { type: "image/png" }) : data;
  }
}

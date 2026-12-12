import type { FullScreenOptions } from "@miragon/modeler-shell";
import {
  mountIdeEditor,
  type IdeCollaborativeModeler,
  type IdeEditorDefinition,
} from "@miragon/modeler-shell/ide";
import type { ConfluenceNotation } from "../core/notation.js";
import { PictureRefresh } from "../core/picture-refresh.js";
import type { ModelChannel, ModelPictures, ModelRepository } from "../core/ports.js";
import { ConfluenceEditorHost } from "./confluence-editor-host.js";
import type { ConfluenceFlags } from "./flags.js";

export interface MountModelOptions<M extends IdeCollaborativeModeler> {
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

/** The PNG of the editor's own export, the picture page exports show. */
async function renderPicture<M extends IdeCollaborativeModeler>(
  editor: IdeEditorDefinition<M>,
  modeler: M,
): Promise<Blob> {
  const png = editor.exports?.["png"];
  if (!png) throw new Error(`The ${editor.name} has no PNG export`);
  const { data } = await png.produce(modeler);
  return typeof data === "string" ? new Blob([data], { type: "image/png" }) : data;
}

/** Mounts a modeler's editor in a Confluence frame, on its model's repository. */
export function mountModel<M extends IdeCollaborativeModeler>(options: MountModelOptions<M>) {
  const { notation, editor, pictures } = options;
  let modeler: M | undefined;
  const pictureRefresh = pictures
    ? new PictureRefresh({
        pictures,
        render: async () => {
          if (!modeler) throw new Error("The editor is not mounted yet");
          return renderPicture(editor, modeler);
        },
      })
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
  const mounted = mountIdeEditor(host, editor);
  modeler = mounted.modeler;
  return mounted;
}

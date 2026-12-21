/** The browser side: a modeler's editor in a Confluence frame, and the model chooser. */
export {
  AgentModelSave,
  ContentType,
  ModelId,
  ModelPicture,
  ModelSync,
  ModelVersion,
  PictureLoader,
  PictureRefresh,
  StoredModel,
  VersionConflictError,
  type AgentModelSaveOptions,
  type AgentSaveResult,
  ConfluenceNotation,
  type ConfluenceNotationOptions,
  type ModelCanvas,
  type ModelChannel,
  type ModelPictures,
  type ModelRepository,
  type ModelSyncOptions,
  type PictureLoaderOptions,
  type PictureRefreshOptions,
  type SyncNotices,
} from "../core/index.js";
export {
  ConfluenceClient,
  ConfluenceSpaces,
  CustomContentModel,
  CustomContentModels,
  PictureAttachment,
  type ConfluenceFetch,
  type ConfluenceResponse,
  type ModelDetails,
  type ModelSummary,
} from "../confluence/index.js";
export type {
  ConfluenceEditor,
  ConfluenceEditorFactory,
  EditorPlatform,
} from "./confluence-editor.js";
export {
  ConfluenceEditorHost,
  type ConfluenceEditorHostOptions,
} from "./confluence-editor-host.js";
export type { ConfluenceFlags, FlagAction } from "./flags.js";
export { ModelChooser, type ModelChooserOptions } from "./model-chooser.js";
export { ModelLibrary, type LibraryNotation, type ModelLibraryOptions } from "./model-library.js";
export { updatedLabel } from "./updated-label.js";
export { ModelFrame, type ModelFrameOptions } from "./model-frame.js";

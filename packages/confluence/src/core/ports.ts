import type { ModelId } from "./model-id.js";
import type { ModelPicture } from "./model-picture.js";
import type { ModelVersion } from "./model-version.js";
import type { StoredModel } from "./stored-model.js";

/** Where one model's versions are kept. */
export interface ModelRepository {
  readonly id: ModelId;
  /** Whether the current user may change the model; a reader gets a locked canvas. */
  canEdit(): Promise<boolean>;
  currentVersion(): Promise<ModelVersion>;
  read(): Promise<StoredModel>;
  readVersion(version: ModelVersion): Promise<StoredModel>;
  /** Writes the next version after `base`; throws `VersionConflictError` on a stale base. */
  write(text: string, base: ModelVersion): Promise<ModelVersion>;
}

/** Where a model keeps its picture for page exports. */
export interface ModelPictures {
  /** Keeps `png` as the model's picture, a picture of `version`. */
  upload(png: Blob, version: ModelVersion): Promise<void>;
  /** The version the picture shows, or nothing while the model has none. */
  shownVersion(): Promise<ModelVersion | undefined>;
  /** The picture, or nothing while the model has none. */
  download(): Promise<ModelPicture | undefined>;
}

/**
 * A model's open copies (its own view, the macros that embed it, the MCP tools) tell each other
 * about a new version. Only the version travels; the text is read under each reader's permissions.
 */
export interface ModelChannel {
  announce(version: ModelVersion): void;
  /** Calls `onVersion` for each version another copy announces; returns the unsubscribe. */
  listen(onVersion: (version: ModelVersion) => void): () => void;
}

/**
 * Confluence refused a write because a newer version than its base exists.
 */
export class VersionConflictError extends Error {
  constructor(readonly base: ModelVersion) {
    super(`A newer version than ${base.number} exists`);
  }
}

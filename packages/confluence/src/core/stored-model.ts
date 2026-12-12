import { ModelVersion } from "./model-version.js";

/**
 * A model's text in one version, as Confluence keeps it.
 */
export class StoredModel {
  static readonly empty = new StoredModel("", ModelVersion.none);

  constructor(
    readonly text: string,
    readonly version: ModelVersion,
  ) {}
}

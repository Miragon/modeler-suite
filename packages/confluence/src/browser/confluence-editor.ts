import type { IdeCollaborativeModeler, IdeEditorDefinition } from "@miragon/modeler-shell/ide";
import type { ConfluenceNotation } from "../core/index.js";
import type { ConfluenceFlags } from "./flags.js";

/** What an editor may ask of the frame it runs in: Forge in the app, the browser in the harness. */
export interface EditorPlatform {
  /** Opens a link outside Confluence, in a new tab. */
  openExternalLink(url: string): void;
  /**
   * Opens the model of the frame's notation, in its model's space, whose title is `title` (case
   * ignored); `false` when the space holds none.
   */
  openModelTitled(title: string): Promise<boolean>;
  /** Atlassian's flags in the frame's corner. */
  readonly flags: ConfluenceFlags;
}

/** A notation's editor for a Confluence frame: the notation and the IDE editor it mounts. */
export interface ConfluenceEditor<M extends IdeCollaborativeModeler> {
  readonly notation: ConfluenceNotation;
  readonly editor: IdeEditorDefinition<M>;
}

/**
 * What a notation app's `./editor` exports as `createConfluenceEditor`: one editor per frame, as an
 * IDE editor may keep what it mounts (popovers, an inspector).
 */
export type ConfluenceEditorFactory<M extends IdeCollaborativeModeler> = (
  platform: EditorPlatform,
) => ConfluenceEditor<M>;

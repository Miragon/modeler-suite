import type { EditNotice } from "@miragon/c4-dsl";
import {
  EDIT_NOTICE_TEXTS,
  deleteDoneText,
  type DeleteDoneEvent,
  type EditRefusedEvent,
} from "@miragon/c4-renderer";

type Notification = { readonly type: "info" | "error"; readonly message: string };

/** The Parent View command at the top of the hierarchy (SPEC 4.5: a landscape has no parent). */
export const NO_PARENT_VIEW_MESSAGE =
  "The System Landscape is the top view: it has no parent view.";

/** The notifications of one editor; a notice about the workspace shows once per editor. */
export class HostNotifications {
  readonly #shown = new Set<EditNotice>();

  /** Go to View… named a view the file no longer has (it changed while the QuickPick was open). */
  static viewMissingMessage(key: string): string {
    return `Couldn't open the view ${key}: the file doesn't have it any more.`;
  }

  /**
   * The message of a notice to show, in the words of the web app's info toast (guide §9: the
   * texts are the renderer's, the same in every host), or `undefined` for one this editor showed
   * already.
   */
  noticeMessage(notice: EditNotice): string | undefined {
    if (!Object.hasOwn(EDIT_NOTICE_TEXTS, notice)) return undefined;
    const message = EDIT_NOTICE_TEXTS[notice];
    if (ONCE_PER_EDITOR.has(notice)) {
      if (this.#shown.has(notice)) return undefined;
      this.#shown.add(notice);
    }
    return message;
  }

  /**
   * A refused edit as the host's notification of the level the web app's toast has (guide §13.5):
   * info where it explains a rule the edit would break, an error where the edit went wrong, as for a
   * refusal that names no level.
   */
  static refusalNotification({ message, level }: EditRefusedEvent): Notification {
    return { type: level === "info" ? "info" : "error", message };
  }

  /**
   * What Delete did, in the words of the web app's info toast (guide §9), since the key chose
   * between the view and the model for the user. Without its Undo: the document's history owns undo
   * in VS Code. `undefined` when no selected item went.
   */
  static deleteDoneNotification(event: DeleteDoneEvent): Notification | undefined {
    const message = deleteDoneText(event);
    return message === undefined ? undefined : { type: "info", message };
  }
}

/**
 * Notices about the workspace rather than the edit: they hold for every edit of a workspace that
 * includes other files, so the user reads each once per editor, not after every element.
 */
const ONCE_PER_EDITOR: ReadonlySet<EditNotice> = new Set([
  "include-not-updated",
  "identifier-may-collide",
]);

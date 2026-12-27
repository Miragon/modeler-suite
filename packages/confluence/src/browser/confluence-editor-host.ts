import {
  mountShell,
  resolveAppearance,
  type FullScreenOptions,
  type Theme,
} from "@miragon/modeler-shell";
import {
  withBeforeDestroy,
  type IdeDocument,
  type IdeDocumentOptions,
  type IdeEditorHost,
  type IdeEditorState,
  type IdeExportFile,
  type IdeShellOptions,
} from "@miragon/modeler-shell/ide";
import { applyAppearance } from "@miragon/modeler-shell/vscode/webview";
import type { ModelTextMerge } from "@miragon/modeler-api";
import {
  ModelSync,
  type ModelVersion,
  type ModelChannel,
  type ModelRepository,
} from "../core/index.js";
import type { ConfluenceFlags } from "./flags.js";
import { FrameStorage } from "./frame-storage.js";

export interface ConfluenceEditorHostOptions {
  repository: ModelRepository;
  merge: ModelTextMerge;
  flags: ConfluenceFlags;
  /** What a model is called in the flags, such as "Event Storming board". */
  modelName: string;
  /** Realtime between the model's open copies; the poll then only backs it up. */
  channel?: ModelChannel | undefined;
  onSaved?: ((version: ModelVersion) => void) | undefined;
  /** Called once the model is on the canvas of a user who may edit it, with its version. */
  onOpenedForEditing?: ((version: ModelVersion) => void) | undefined;
  /** The zoom panel's full screen button: the macro opens its modal, the modal closes itself. */
  fullScreen?: FullScreenOptions | undefined;
}

/**
 * Confluence as an IDE host of a modeler's editor: the shell on the `ide` host, the model in its
 * repository kept in step by `ModelSync`, notifications as Atlassian flags. The canvas owns undo,
 * as Confluence keeps no history of the model's own.
 */
export class ConfluenceEditorHost implements IdeEditorHost {
  readonly kind = "confluence";
  readonly canvasOwnsHistory = true;
  readonly state: IdeEditorState;
  readonly #options: ConfluenceEditorHostOptions;
  #sync: ModelSync | undefined;

  constructor(options: ConfluenceEditorHostOptions) {
    this.#options = options;
    const storage = new FrameStorage();
    const legendOpen = storage.read("legendOpen");
    this.state = {
      view: undefined,
      legendOpen: typeof legendOpen === "boolean" ? legendOpen : undefined,
      writeLegendOpen: (open) => storage.write("legendOpen", open),
      read: (key) => storage.read(key),
      write: (key, value) => storage.write(key, value),
      persistView: () => () => undefined,
    };
    window.addEventListener("pagehide", () => void this.flush());
  }

  /** Uploads a pending edit now, before the frame or the modal closes. */
  flush(): Promise<void> {
    return this.#sync?.flush() ?? Promise.resolve();
  }

  mountShell(root: HTMLElement, shellOptions: IdeShellOptions) {
    const stopFollowingMode = this.#followConfluenceMode(shellOptions.themes);
    try {
      const shell = mountShell(root, {
        ...shellOptions,
        host: "ide",
        keyScope: "document",
        fullScreen: this.#options.fullScreen,
      });
      return withBeforeDestroy(shell, stopFollowingMode);
    } catch (error) {
      stopFollowingMode();
      throw error;
    }
  }

  async connectDocument(
    _shell: unknown,
    documentOptions: IdeDocumentOptions,
  ): Promise<IdeDocument> {
    const { repository, merge, flags, modelName, channel, onSaved, onOpenedForEditing } =
      this.#options;
    const editable = await repository.canEdit().catch((error: unknown) => {
      console.warn("modeler-confluence: permissions unknown, the model stays editable", error);
      return true;
    });
    const sync = new ModelSync({
      repository,
      merge,
      channel,
      onSaved,
      pollMs: channel ? 60_000 : undefined,
      canvas: {
        importText: documentOptions.importText,
        exportText: documentOptions.exportText,
        canWrite: () => editable && documentOptions.canWrite(),
      },
      notices: {
        conflict: (error, restoreMine) => {
          console.warn("modeler-confluence: merge conflict", error);
          flags.show(
            "error",
            `Someone changed the same element of the ${modelName} as you. It shows their version.`,
            { text: "Restore my edit", onClick: restoreMine },
          );
        },
        saveFailed: (error) => {
          console.error("modeler-confluence: save failed", error);
          flags.show("error", ConfluenceEditorHost.#saveFailedMessage(error, modelName));
        },
      },
    });
    this.#sync = sync;
    if (editable && onOpenedForEditing)
      void sync.ready.then(() => onOpenedForEditing(sync.version));
    const { withExampleInserted } = documentOptions;
    return {
      pushEdit: () => sync.pushEdit(),
      ready: sync.ready,
      imported: () => sync.idle(),
      readOnly: !editable,
      insertExample: () => {
        if (withExampleInserted) sync.replaceDocument(withExampleInserted(""));
      },
      disconnect: () => sync.disconnect(),
    };
  }

  /** An export the user asked for, downloaded from the frame. */
  async saveExport(file: IdeExportFile): Promise<void> {
    const blob =
      typeof file.data === "string" ? new Blob([file.data], { type: file.mimeType }) : file.data;
    const url = URL.createObjectURL(blob);
    Object.assign(document.createElement("a"), { href: url, download: file.suggestedName }).click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  }

  notify(severity: "info" | "error", message: string): void {
    this.#options.flags.show(severity, message);
  }

  /**
   * Follows Confluence's mode: Forge's `view.theme.enable()` writes `data-color-mode` on `<html>`,
   * the harness writes the same attribute. Returns the stop.
   */
  #followConfluenceMode(themes: readonly Theme[]): () => void {
    const html = document.documentElement;
    const show = (): void => {
      const theme = html.getAttribute("data-color-mode") === "dark" ? "dark" : "light";
      applyAppearance(resolveAppearance({ theme }, themes));
    };
    show();
    const observer = new MutationObserver(show);
    observer.observe(html, { attributes: true, attributeFilter: ["data-color-mode"] });
    return () => observer.disconnect();
  }

  /**
   * What a failed save tells the user: that Confluence refuses their edit, or that the save is tried
   * again, as after its rate limit or a dropped connection.
   */
  static #saveFailedMessage(error: unknown, modelName: string): string {
    const status =
      typeof error === "object" && error !== null && "status" in error ? error.status : undefined;
    return status === 401 || status === 403
      ? `Couldn't save the ${modelName}: Confluence says you may not edit it.`
      : `Couldn't save the ${modelName} yet. It tries again on its own while this page stays open.`;
  }
}

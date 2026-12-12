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
import { ModelSync } from "../core/model-sync.js";
import type { ModelVersion } from "../core/model-version.js";
import type { ModelChannel, ModelRepository } from "../core/ports.js";
import type { ConfluenceFlags } from "./flags.js";

export interface ConfluenceEditorHostOptions {
  repository: ModelRepository;
  merge: ModelTextMerge;
  flags: ConfluenceFlags;
  /** What a model is called in the flags, such as "Event Storming board". */
  modelName: string;
  /** Realtime between the model's open copies; the poll then only backs it up. */
  channel?: ModelChannel | undefined;
  onSaved?: ((version: ModelVersion) => void) | undefined;
  /** The zoom panel's full screen button: the macro opens its modal, the modal closes itself. */
  fullScreen?: FullScreenOptions | undefined;
}

const STATE_PREFIX = "miragon.modeler.";

/** The modeler's own preferences, in the frame's storage when it has one. */
const frameState = {
  read(key: string): unknown {
    try {
      const raw = localStorage.getItem(STATE_PREFIX + key);
      return raw === null ? undefined : (JSON.parse(raw) as unknown);
    } catch {
      return undefined;
    }
  },
  write(key: string, value: unknown): void {
    try {
      localStorage.setItem(STATE_PREFIX + key, JSON.stringify(value));
    } catch {
      // A frame without storage keeps the preference for the session only.
    }
  },
};

/**
 * Follows Confluence's mode: Forge's `view.theme.enable()` writes `data-color-mode` on `<html>`,
 * the harness writes the same attribute.
 */
function followConfluenceMode(themes: readonly Theme[]): () => void {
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

function download(file: IdeExportFile): void {
  const blob =
    typeof file.data === "string" ? new Blob([file.data], { type: file.mimeType }) : file.data;
  const url = URL.createObjectURL(blob);
  Object.assign(document.createElement("a"), { href: url, download: file.suggestedName }).click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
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
    const legendOpen = frameState.read("legendOpen");
    this.state = {
      view: undefined,
      legendOpen: typeof legendOpen === "boolean" ? legendOpen : undefined,
      writeLegendOpen: (open) => frameState.write("legendOpen", open),
      read: frameState.read,
      write: frameState.write,
      persistView: () => () => undefined,
    };
    window.addEventListener("pagehide", () => void this.flush());
  }

  /** Uploads a pending edit now, before the frame or the modal closes. */
  flush(): Promise<void> {
    return this.#sync?.flush() ?? Promise.resolve();
  }

  mountShell(root: HTMLElement, shellOptions: IdeShellOptions) {
    const stopFollowingMode = followConfluenceMode(shellOptions.themes);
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
    const { repository, merge, flags, modelName, channel, onSaved } = this.#options;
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
          flags.show("error", `Couldn't save the ${modelName}. Check your edit rights.`);
        },
      },
    });
    this.#sync = sync;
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

  async saveExport(file: IdeExportFile): Promise<void> {
    download(file);
  }

  notify(severity: "info" | "error", message: string): void {
    this.#options.flags.show(severity, message);
  }
}

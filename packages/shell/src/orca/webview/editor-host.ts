import type { IdeEditorHost } from "../../ide/index.js";
import type { OrcaTextMerge } from "./api.js";
import { connectOrcaDocumentSync } from "./orca-document-sync.js";
import { mountOrcaShell } from "./orca-mount.js";
import { saveExport } from "./save-export.js";

export interface OrcaEditorHostOptions {
  /** The notation's three-way merge (`ModelTextMerge` of `@miragon/modeler-api`). */
  merge: OrcaTextMerge;
  /** Orca's quiet time before it sends a change, default 250 ms. */
  debounceMs?: number | undefined;
}

/**
 * Values the Orca editor host keeps in the frame's storage, under one prefix.
 */
class FrameStorage {
  constructor(private readonly prefix: string) {}

  read(key: string): unknown {
    try {
      const raw = localStorage.getItem(this.prefix + key);
      return raw === null ? undefined : (JSON.parse(raw) as unknown);
    } catch {
      return undefined;
    }
  }

  write(key: string, value: unknown): void {
    try {
      localStorage.setItem(this.prefix + key, JSON.stringify(value));
    } catch {
      // A frame without storage keeps the preference for the session only.
    }
  }
}

const LEGEND_KEY = "legendOpen";

/**
 * An Orca custom editor frame as an `IdeEditorHost`: `mountOrcaShell`, `orca.document.session()`
 * with the notation's `merge`, exports through Orca's save dialog. Orca never tells the frame the
 * file's path, so no view is kept per file; the legend and the modeler's own keys are kept per
 * plugin. The canvas owns undo, and Orca has neither diagnostics nor palette commands for an editor.
 */
export function orcaEditorHost(options: OrcaEditorHostOptions): IdeEditorHost {
  // Orca keeps one store per plugin, not per file, so these are the modeler's preferences.
  const storage = new FrameStorage("miragon.modeler.");
  const legendOpen = storage.read(LEGEND_KEY);
  return {
    kind: "orca",
    canvasOwnsHistory: true,
    state: {
      view: undefined,
      legendOpen: typeof legendOpen === "boolean" ? legendOpen : undefined,
      writeLegendOpen: (open) => storage.write(LEGEND_KEY, open),
      read: (key) => storage.read(key),
      write: (key, value) => storage.write(key, value),
      persistView: () => () => undefined,
    },
    mountShell: (root, shellOptions) => mountOrcaShell(root, shellOptions),
    async connectDocument(_shell, documentOptions) {
      const sync = await connectOrcaDocumentSync({
        importText: documentOptions.importText,
        exportText: documentOptions.exportText,
        canWrite: documentOptions.canWrite,
        merge: options.merge,
        debounceMs: options.debounceMs,
        onMergeConflict: (error) =>
          console.warn(
            "@miragon/modeler-shell: the file changed outside the editor where it was edited; Orca asks to reload or overwrite",
            error,
          ),
      });
      const { withExampleInserted } = documentOptions;
      return {
        pushEdit: sync.pushEdit,
        ready: sync.ready,
        imported: sync.imported,
        get readOnly() {
          return sync.readOnly;
        },
        insertExample: () => {
          if (!withExampleInserted || sync.readOnly) return;
          sync.replaceDocument(withExampleInserted(sync.session.value));
        },
        disconnect: sync.disconnect,
      };
    },
    async saveExport(file) {
      await saveExport({
        suggestedName: file.suggestedName,
        mimeType: file.mimeType,
        data: file.data,
      });
    },
    notify: (severity, message) =>
      severity === "error" ? console.error(message) : console.warn(message),
  };
}

import type {
  DocumentHostMessage,
  DocumentWebviewMessage,
} from "@miragon/modeler-shell/vscode/extension";

/**
 * The messages between the extension host and the webview: the shell's document plumbing
 * (`init`, `update`, `problems`, `command`, `edit`, `showProblems`, `insertExample`, `error`), the
 * export, the save's flush and the PNG editor's round trip. The shell's `modelerShell.appearance`
 * messages arrive on the same window.
 */

export type WebviewCommand = "fitView" | "exportPng" | "exportSvg";

export type HostToWebview =
  | DocumentHostMessage
  /** A save (`includeDraft`) commits a draft still typed in the panels first, a backup does not. */
  | { type: "requestPng"; id: number; includeDraft: boolean }
  /** About to save: commit any draft in the panels (reply: `flushed`, after its `edit`). */
  | { type: "flush"; id: number };

export type WebviewToHost =
  | DocumentWebviewMessage
  /** SVG as text, PNG as Base64; `fontFallback` when its labels are in the system sans. */
  | { type: "export"; format: "svg" | "png"; data: string; fontFallback?: true }
  | { type: "pngResponse"; id: number; data?: string; error?: string; fontFallback?: true }
  /** Reply to `flush`: every `edit` it caused was posted before this. */
  | { type: "flushed"; id: number };

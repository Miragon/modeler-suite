import type {
  DocumentHostMessage,
  DocumentWebviewMessage,
} from "@miragon/modeler-shell/vscode/extension";

/**
 * The messages between the extension and the webview: the shell's document plumbing plus the
 * export. Host to webview: `init` and `update` with the text, `problems`, `command`. Webview to
 * host: `edit` with the serialized text, `showProblems`, `insertExample`, `error`, and `export`
 * (a PNG says whether its labels fell back to the system font).
 */

/** Board actions that exist both in the webview menu and as Command Palette commands. */
export type WebviewCommand =
  "fitView" | "exportPng" | "exportSvg" | "exportPngTransparent" | "exportJson";

/** What an export carries: SVG and JSON as text, the PNGs in Base64. */
export type ExportFormat = "svg" | "png" | "png-transparent" | "json";

export type HostToWebview = DocumentHostMessage;

export type WebviewToHost =
  | DocumentWebviewMessage
  /** Trigger an export (SVG and JSON = text, PNG = Base64). */
  | { type: "export"; format: ExportFormat; data: string; fontFallback?: boolean };

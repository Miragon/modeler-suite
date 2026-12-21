import type {
  DocumentHostMessage,
  DocumentWebviewMessage,
} from "@miragon/modeler-shell/vscode/extension";

/**
 * Messages between the extension host and the webview of both editors: the shell's document
 * plumbing plus the export and the PNG editor's render requests (only a browser rasterizes).
 */

/** File formats the webview can export to (text = UTF-8, PNG = Base64). */
export type ExportFormat = "png" | "svg" | "json" | "cml";

/** Map actions that exist both in the webview menu and as Command Palette commands. */
export type WebviewCommand = "fitView" | "exportPng" | "exportSvg" | "exportJson" | "exportCml";

export type HostToWebview = DocumentHostMessage | { type: "requestPng"; id: number };

export type WebviewToHost =
  | DocumentWebviewMessage
  /** `fontFallback`: Geist could not be embedded, so the PNG's labels are in the system font. */
  | { type: "export"; format: ExportFormat; data: string; fontFallback?: boolean }
  | { type: "pngResponse"; id: number; data?: string; error?: string; fontFallback?: boolean };

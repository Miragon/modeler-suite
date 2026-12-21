import type {
  DocumentHostMessage,
  DocumentWebviewMessage,
} from "@miragon/modeler-shell/vscode/extension";

/**
 * The messages between the extension host and the webview: the shell's document plumbing plus the
 * export. An `edit` comes only when the canvas's canonical JSON differs from the last one shown;
 * the serializer is deterministic, so string equality is reliable.
 */

/** Diagram actions that exist both in the webview menu and as Command Palette commands. */
export type WebviewCommand = "fitView" | "exportPng" | "exportSvg";

export type HostToWebview = DocumentHostMessage;

export type WebviewToHost =
  | DocumentWebviewMessage
  /** An image export (SVG text, PNG Base64); `fontFallback`: Geist could not be embedded. */
  | { type: "export"; format: "svg" | "png"; data: string; fontFallback?: boolean };

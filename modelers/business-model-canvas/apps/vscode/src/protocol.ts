import type {
  DocumentHostMessage,
  DocumentWebviewMessage,
} from "@miragon/modeler-shell/vscode/extension";

/**
 * Messages between the extension host and the webview: the shell's document plumbing plus the
 * export. The webview sends an `edit` only when the canvas's canonical text differs from the one it
 * showed last; the serializer is deterministic, so string equality holds.
 */

/** Diagram actions that exist both in the webview menu and as Command Palette commands. */
export type WebviewCommand = "fitView" | "exportPng" | "exportSvg";

export type HostToWebview = DocumentHostMessage;

export type WebviewToHost =
  | DocumentWebviewMessage
  /** SVG as text, PNG as Base64; `fontFallback`: Geist could not be embedded in the PNG. */
  | { type: "export"; format: "svg" | "png"; data: string; fontFallback?: boolean };

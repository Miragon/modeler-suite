import { ShortcutsDialog } from "@miragon/modeler-shell/testing";
import { SHORTCUTS_KEY, diagramShortcuts } from "@miragon/business-model-canvas-renderer/menu";

/**
 * The kit's `shortcutsDialog` hook with the canvas's own groups, as the Help entry lists them. Only
 * the web app binds the key and lists its file keys; the IDE hosts pass the key on to the workbench.
 */
export function canvasShortcutsDialog(host: "webapp" | "ide"): ShortcutsDialog {
  return new ShortcutsDialog({
    shellAt: host === "webapp" ? "__businessModelCanvasApp.shell" : "shell",
    groups: (chrome) =>
      diagramShortcuts(
        chrome,
        host === "webapp" ? { shortcutsKey: SHORTCUTS_KEY, fileKeys: true } : {},
      ),
  });
}

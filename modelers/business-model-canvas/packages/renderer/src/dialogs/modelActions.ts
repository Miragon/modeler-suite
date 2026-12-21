import type Canvas from "diagram-js/lib/core/Canvas";
import type EventBus from "diagram-js/lib/core/EventBus";
import { openCanvasTitleDialog } from "./CanvasTitleDialog.js";
import type { ChromeDialog, DialogChrome } from "./form.js";
import type { HostLauncher } from "../host-launcher/index.js";
import type { CanvasModeling } from "../modeling/index.js";
import { READ_ONLY_CHANGED_EVENT } from "../read-only/index.js";
import type { DiagramModelActions } from "../menu/index.js";

interface ServiceSource {
  get<T>(name: string, strict?: boolean): T;
}

export interface CanvasModelActions extends DiagramModelActions {
  /** Closes an open title dialog: the host's teardown. */
  close(): void;
}

/**
 * The Model group's dialog. `chrome` is read when it opens, since a host's menu exists before its
 * chrome. It closes on a lock and on an import: its Apply would put the old title back.
 */
export function canvasModelActions(
  diagram: ServiceSource,
  chrome: () => Omit<DialogChrome, "focusFallback">,
): CanvasModelActions {
  const modeling = diagram.get<CanvasModeling>("canvasModeling");
  const canvas = diagram.get<Canvas>("canvas");
  let open: ChromeDialog | undefined;
  const withFallback = (): DialogChrome => ({ ...chrome(), focusFallback: () => canvas.focus() });
  const eventBus = diagram.get<EventBus>("eventBus");
  eventBus.on(READ_ONLY_CHANGED_EVENT, (event: { readOnly?: boolean }) => {
    if (event.readOnly) open?.close();
  });
  eventBus.on("import.done", () => open?.close());
  const launcher = diagram.get<HostLauncher | undefined>("hostLauncher", false);
  const showCanvasTitle = (): void => {
    open?.close();
    open = openCanvasTitleDialog(withFallback(), modeling);
  };
  launcher?.registerCanvasTitle(showCanvasTitle);
  return {
    showCanvasTitle,
    stickyColumns: () => modeling.stickyColumns(),
    setStickyColumns: (columns) => modeling.setStickyColumns(columns),
    close: () => open?.close(),
  };
}

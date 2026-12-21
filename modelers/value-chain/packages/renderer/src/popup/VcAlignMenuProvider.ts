import type PopupMenu from "diagram-js/lib/features/popup-menu/PopupMenu";
import type AlignElements from "diagram-js/lib/features/align-elements/AlignElements";
import type DistributeElements from "diagram-js/lib/features/distribute-elements/DistributeElements";
import type { Element } from "diagram-js/lib/model/Types";
import { isVcShape } from "../model/index.js";
import { leaveKeysOnHiddenMenuToPage } from "@miragon/modeler-diagram-js";

export const ALIGN_MENU_PROVIDER_ID = "vc-align-elements";

interface PopupMenuEntry {
  label: string;
  group?: string;
  imageHtml?: string;
  action: () => void;
}

/** The content of each align or distribute icon, drawn on the 16 grid. */
const ICON_CONTENT = {
  left: '<path d="M3 2v12"/><rect x="5" y="4" width="8" height="3"/><rect x="5" y="9" width="5" height="3"/>',
  center:
    '<path d="M8 2v12"/><rect x="4" y="4" width="8" height="3"/><rect x="5.5" y="9" width="5" height="3"/>',
  right:
    '<path d="M13 2v12"/><rect x="3" y="4" width="8" height="3"/><rect x="6" y="9" width="5" height="3"/>',
  top: '<path d="M2 3h12"/><rect x="4" y="5" width="3" height="8"/><rect x="9" y="5" width="3" height="5"/>',
  middle:
    '<path d="M2 8h12"/><rect x="4" y="4" width="3" height="8"/><rect x="9" y="5.5" width="3" height="5"/>',
  bottom:
    '<path d="M2 13h12"/><rect x="4" y="3" width="3" height="8"/><rect x="9" y="6" width="3" height="5"/>',
  horizontal:
    '<rect x="2" y="5" width="3" height="6"/><rect x="6.5" y="5" width="3" height="6"/><rect x="11" y="5" width="3" height="6"/>',
  vertical:
    '<rect x="5" y="2" width="6" height="3"/><rect x="5" y="6.5" width="6" height="3"/><rect x="5" y="11" width="6" height="3"/>',
} as const;

/** Align/distribute menu for multi-selections, opened from the context pad. */
export default class VcAlignMenuProvider {
  static $inject = ["popupMenu", "alignElements", "distributeElements"];

  constructor(
    popupMenu: PopupMenu,
    private readonly alignElements: AlignElements,
    private readonly distributeElements: DistributeElements,
  ) {
    popupMenu.registerProvider(ALIGN_MENU_PROVIDER_ID, this);
    leaveKeysOnHiddenMenuToPage(popupMenu);
  }

  getPopupMenuEntries(target: Element | Element[]): Record<string, PopupMenuEntry> {
    const elements = (Array.isArray(target) ? target : [target]).filter(isVcShape) as Element[];
    if (elements.length < 2) {
      return {};
    }

    const align = (type: string, label: string, icon: string): PopupMenuEntry => ({
      label,
      group: "align",
      imageHtml: VcAlignMenuProvider.iconSvg(icon),
      action: () => this.alignElements.trigger(elements, type as never),
    });

    const entries: Record<string, PopupMenuEntry> = {
      "align-left": align("left", "Align left", ICON_CONTENT.left),
      "align-center": align("center", "Align center", ICON_CONTENT.center),
      "align-right": align("right", "Align right", ICON_CONTENT.right),
      "align-top": align("top", "Align top", ICON_CONTENT.top),
      "align-middle": align("middle", "Align middle", ICON_CONTENT.middle),
      "align-bottom": align("bottom", "Align bottom", ICON_CONTENT.bottom),
    };

    if (elements.length >= 3) {
      entries["distribute-horizontally"] = {
        label: "Distribute horizontally",
        group: "distribute",
        imageHtml: VcAlignMenuProvider.iconSvg(ICON_CONTENT.horizontal),
        action: () => this.distributeElements.trigger(elements, "horizontal"),
      };
      entries["distribute-vertically"] = {
        label: "Distribute vertically",
        group: "distribute",
        imageHtml: VcAlignMenuProvider.iconSvg(ICON_CONTENT.vertical),
        action: () => this.distributeElements.trigger(elements, "vertical"),
      };
    }

    return entries;
  }

  private static iconSvg(content: string): string {
    return (
      '<svg viewBox="0 0 16 16" width="16" height="16" fill="none" stroke="currentColor" ' +
      `stroke-width="1.3" stroke-linecap="round" aria-hidden="true">${content}</svg>`
    );
  }
}

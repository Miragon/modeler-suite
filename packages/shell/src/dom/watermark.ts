import type { ShellMessages } from "../core/index.js";
import { createElement } from "./element.js";
import type { Ledger } from "./ledger.js";
import { KOMET, WORDMARK, type LogoGeometry } from "./watermark-geometry.js";

export const WATERMARK_HREF = "https://www.miragon.io/";

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";

export interface WatermarkController {
  /** The `<a class="cd-shell-watermark" data-chrome="watermark">`. */
  readonly element: HTMLAnchorElement;
  destroy(): void;
}

/**
 * The comet's own green (`--cd-gruen`, as in `miragon-komet-gruen.svg`): it is green in both modes,
 * unlike the wordmark, which follows `--cd-ui-wortmarke`. A fill attribute, because the chrome's
 * stylesheets read roles only.
 */
// brand-lint-disable-next-line
const KOMET_GREEN = "#00e676";

function logo(ownerDocument: Document, geometry: LogoGeometry, className: string): SVGElement {
  const svg = ownerDocument.createElementNS(SVG_NAMESPACE, "svg");
  svg.setAttribute("viewBox", geometry.viewBox);
  svg.setAttribute("class", className);
  if (geometry === KOMET) svg.setAttribute("fill", KOMET_GREEN);
  svg.setAttribute("aria-hidden", "true");
  svg.setAttribute("focusable", "false");
  for (const [tag, value] of geometry.shapes) {
    const shape = ownerDocument.createElementNS(SVG_NAMESPACE, tag);
    shape.setAttribute(tag === "path" ? "d" : "points", value);
    svg.append(shape);
  }
  return svg;
}

/**
 * The Miragon watermark, like the one bpmn.io's licence asks for: the comet and the wordmark in one
 * link to miragon.io, at the bottom right of every host (web, IDE, embedded). It has no option and
 * no way to hide it; the layout (raised zoom row, toasts, the inspector) leaves its place free,
 * above the zoom panel. Sizes (`shell-dom.css`): the wordmark 96px wide (design system §2) and the
 * comet 40px, the box 160 × 24px, and the conformance kit checks that nothing covers it.
 */
export function createWatermark(
  ownerDocument: Document,
  messages: ShellMessages,
  mountIndex: number,
  ledger: Ledger,
): WatermarkController {
  const newTabId = `cd-shell-watermark-${mountIndex}-new-tab`;
  const element = createElement(
    ownerDocument,
    "a",
    {
      class: "cd-shell-watermark",
      "data-chrome": "watermark",
      href: WATERMARK_HREF,
      target: "_blank",
      rel: "noopener noreferrer",
      "aria-label": "Miragon",
      "aria-describedby": newTabId,
    },
    logo(ownerDocument, KOMET, "cd-shell-watermark-komet"),
    logo(ownerDocument, WORDMARK, "cd-shell-watermark-wordmark"),
    createElement(ownerDocument, "span", { id: newTabId, hidden: "" }, messages.opensInNewTab),
  );
  const destroy = (): void => element.remove();
  ledger.defer(destroy);
  return { element, destroy };
}

import { MarkupWriter } from "@miragon/modeler-diagram-js";

export type { Markup, MarkupAttributes } from "@miragon/modeler-diagram-js";

/**
 * The markup of the slots a host fills with `innerHTML` (legend rows, palette previews): every
 * attribute value escaped, so a colour the document carries stays a value and never becomes
 * markup, and every number rounded to three places.
 */
export const PREVIEW_MARKUP = new MarkupWriter({ decimals: 3 });

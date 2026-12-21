import type { ModuleDeclaration } from "didi";
import CopyPasteModule from "diagram-js/lib/features/copy-paste";
import TtCopyPaste from "./TtCopyPaste.js";
import TtCopyPasteProps from "./TtCopyPasteProps.js";

/** diagram-js's copy-paste with the model's ids and the `tt*` props kept. */
export const ttCopyPasteModule: ModuleDeclaration = {
  __depends__: [CopyPasteModule],
  __init__: ["ttCopyPasteProps"],
  copyPaste: ["type", TtCopyPaste],
  ttCopyPasteProps: ["type", TtCopyPasteProps],
};

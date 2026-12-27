import type { ModuleDeclaration } from "didi";
import CreatePreviewLook from "./CreatePreviewLook.js";
import FramePreview from "./FramePreview.js";

/** The live feedback of a move, create or resize: the frames it changes and the create's look. */
export const framePreviewModule: ModuleDeclaration = {
  __init__: ["c4FramePreview", "c4CreatePreviewLook"],
  c4FramePreview: ["type", FramePreview],
  c4CreatePreviewLook: ["type", CreatePreviewLook],
};

export { CreatedMembers } from "./createdMembers.js";

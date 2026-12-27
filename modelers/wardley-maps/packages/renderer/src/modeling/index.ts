import type { ModuleDeclaration } from "didi";
import MouseModule from "diagram-js/lib/features/mouse";
import CreateModule from "diagram-js/lib/features/create";
import WardleyModeling from "./WardleyModeling.js";
import WardleyCopyPaste from "./WardleyCopyPaste.js";
import MapProjection from "./MapProjection.js";
import { livePreviewModule } from "../live-preview/index.js";

/** In-place re-projection of all shapes onto a new plot size (used by `wardley.map.resize`). */
export const mapProjectionModule: ModuleDeclaration = {
  __depends__: [livePreviewModule],
  wardleyMapProjection: ["type", MapProjection],
};

/** High-level Wardley mutations + registration of the custom command handlers. */
export const wardleyModelingModule: ModuleDeclaration = {
  // Mouse/Create are needed by the paste preview (clones attach to the cursor).
  __depends__: [MouseModule, CreateModule, mapProjectionModule],
  __init__: ["wardleyModeling"],
  wardleyModeling: ["type", WardleyModeling],
  wardleyCopyPaste: ["type", WardleyCopyPaste],
};

export { default as WardleyModeling } from "./WardleyModeling.js";
export { default as WardleyCopyPaste } from "./WardleyCopyPaste.js";
export { RESIZE_MAP, UPDATE_CONFIG } from "./WardleyModeling.js";
export type { DrawingGeometry } from "./WardleyModeling.js";
export type { EvolveOptions } from "@miragon/wardley-schema-model";
export { default as MapProjection } from "./MapProjection.js";
export type { ProjectionSnapshot } from "./MapProjection.js";
export { MapRoot } from "./MapRoot.js";
export type { MapConfigUpdate } from "./MapRoot.js";

import { LucideIcon } from "./lucide.js";

export const ICONS = {
  lassoTool: new LucideIcon("square-dashed-mouse-pointer").svg(),
  handTool: new LucideIcon("hand").svg(),
  connectTool: new LucideIcon("workflow").svg(),
} as const;

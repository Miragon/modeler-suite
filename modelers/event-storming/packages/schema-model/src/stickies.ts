import type { ElementType } from "./types.js";

/** The eight sticky kinds that take a retype: every element kind but notes and drawings. */
export const STICKY_ELEMENT_TYPES = [
  "event",
  "command",
  "actor",
  "aggregate",
  "policy",
  "readmodel",
  "external",
  "hotspot",
] as const;

export type StickyElementType = (typeof STICKY_ELEMENT_TYPES)[number];

export function isStickyElementType(elementType: ElementType): elementType is StickyElementType {
  return (STICKY_ELEMENT_TYPES as readonly ElementType[]).includes(elementType);
}

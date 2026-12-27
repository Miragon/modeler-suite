/** The notation's shapes for the legend and the inspector, the palette's glyphs, not Lucide. */

import {
  annotationIconSvg,
  flowIconSvg,
  interactionIconSvg,
  teamIconSvg,
} from "@miragon/team-topologies-renderer";
import type { InteractionMode, TeamType } from "@miragon/team-topologies-schema-model";

const PREVIEW_SIZE = 24;

function Glyph({ markup, size }: { markup: string; size: number }) {
  return (
    <span
      className="tt-shape-icon"
      style={{ width: size, height: size }}
      aria-hidden="true"
      // Trusted markup: the renderer's glyphs from its notation spec, never a user's text.
      dangerouslySetInnerHTML={{ __html: markup }}
    />
  );
}

export function TeamIcon({ type, size = PREVIEW_SIZE }: { type: TeamType; size?: number }) {
  return <Glyph markup={teamIconSvg(type)} size={size} />;
}

export function InteractionIcon({
  mode,
  size = PREVIEW_SIZE,
}: {
  mode: InteractionMode;
  size?: number;
}) {
  return <Glyph markup={interactionIconSvg(mode)} size={size} />;
}

export function FlowIcon({ size = PREVIEW_SIZE }: { size?: number }) {
  return <Glyph markup={flowIconSvg()} size={size} />;
}

export function AnnotationIcon({ size = PREVIEW_SIZE }: { size?: number }) {
  return <Glyph markup={annotationIconSvg()} size={size} />;
}

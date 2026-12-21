/** Every Lucide icon, at guide §11's size and stroke; decorative, the control carries the name. */

import type { LucideIcon } from "lucide-react";

type IconComponent = LucideIcon;

interface IconProps {
  icon: IconComponent;
  className?: string;
}

export function Icon({ icon: LucideGlyph, className }: IconProps) {
  return (
    <LucideGlyph
      className={className ? `tt-icon ${className}` : "tt-icon"}
      size={16}
      strokeWidth={2.5}
      aria-hidden="true"
      focusable="false"
    />
  );
}

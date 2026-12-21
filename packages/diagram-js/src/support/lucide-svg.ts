/** How large a Lucide icon is drawn: its width and height in px and its stroke on the 24 grid. */
export interface LucideIconSize {
  readonly size: number;
  readonly strokeWidth: number;
}

/**
 * A Lucide icon as inline SVG in `currentColor` at one size, so the surrounding role decides its
 * colour. A renderer keeps the icon nodes it draws (with their licence notice) and hands their
 * markup in.
 */
export class LucideSvg implements LucideIconSize {
  /** Guide §5.14, §11: an icon of the chrome, the context pad included, 16px at stroke 2.5. */
  static readonly CHROME: LucideSvg = Object.freeze(new LucideSvg({ size: 16, strokeWidth: 2.5 }));

  /** Guide §5.5, §11: a palette tool, 20px at stroke 2, the same 1.67px line as the chrome. */
  static readonly PALETTE_TOOL: LucideSvg = Object.freeze(
    new LucideSvg({ size: 20, strokeWidth: 2 }),
  );

  readonly size: number;
  readonly strokeWidth: number;

  constructor({ size, strokeWidth }: LucideIconSize) {
    this.size = size;
    this.strokeWidth = strokeWidth;
  }

  /** `nodes`: the icon's elements as markup, from Lucide's `icon-nodes.json`. */
  of(nodes: string): string {
    return (
      `<svg xmlns="http://www.w3.org/2000/svg" width="${this.size}" height="${this.size}" ` +
      `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${this.strokeWidth}" ` +
      `stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">` +
      `${nodes}</svg>`
    );
  }
}

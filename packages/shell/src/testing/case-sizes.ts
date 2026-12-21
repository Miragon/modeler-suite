import type { Size } from "../core/index.js";

/** Wide, narrow and very narrow (guide §5.15); 900 is above, 700 below the low breakpoint. */
export const DEFAULT_SIZES: readonly Size[] = [
  { width: 1280, height: 900 },
  { width: 720, height: 700 },
  { width: 420, height: 700 },
];

/**
 * The sizes a case runs at: the harness's `sizes`, else the defaults.
 */
export class CaseSizes {
  constructor(private readonly sizes: readonly Size[] | undefined) {}

  /** The first size, the size a case opens at once; else the widest default. */
  first(): Size {
    return (this.sizes ?? DEFAULT_SIZES)[0] ?? DEFAULT_SIZES[0]!;
  }

  static label(size: Size): string {
    return `${size.width} × ${size.height}`;
  }
}

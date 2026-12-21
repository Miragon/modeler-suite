/**
 * What the browser files of this package share beside the board they mounted through
 * `mountHostBoard` (which answers the state a node says and arms by a real double-click): how
 * long they wait, the place of what a person clicks, the contrast of two colours.
 */

/** an editor answers and the board moves within a few frames, and slower on a busy machine */
export const SOON = { timeout: 8000 } as const;
export const OUTSIDE_THE_BOARD = { x: 1250, y: 770 } as const;

export const centreOf = (element: Element): { x: number; y: number } => {
  const box = element.getBoundingClientRect();
  return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
};
/** the contrast of two colours as `getComputedStyle` writes them */
export function contrast(foreground: string, background: string): number {
  const luminance = (colour: string): number => {
    const channels = (colour.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number);
    const [red = 0, green = 0, blue = 0] = channels.map((value) => {
      const part = value / 255;
      return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const [light, dark] = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return ((light ?? 0) + 0.05) / ((dark ?? 0) + 0.05);
}

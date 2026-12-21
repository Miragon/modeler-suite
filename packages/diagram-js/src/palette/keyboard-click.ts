/**
 * A click without a pointer (`detail` 0): what the palette toolbar, the shell's palette skin and
 * the browser dispatch for Enter or Space on an entry.
 */
export function isKeyboardClick(event: Event): boolean {
  return event.type === "click" && (event as MouseEvent).detail === 0;
}

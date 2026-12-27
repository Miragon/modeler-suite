/**
 * An activation of a control, told apart by what caused it: a pointer's click, or a keyboard,
 * the palette or a screen reader.
 */
export class Activation {
  constructor(private readonly event: Event) {}

  /**
   * A click from a mouse, pen or finger (`detail` ≥ 1). Enter and Space on a button, the palette's
   * synthetic click and a desktop screen reader's activation have `detail` 0.
   */
  byPointer(): boolean {
    return (this.event as MouseEvent).detail > 0;
  }
}

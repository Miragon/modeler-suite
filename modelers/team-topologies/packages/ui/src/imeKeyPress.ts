/** A key press, read for the input method editor that may take it for its composition. */
export class ImeKeyPress {
  constructor(private readonly event: KeyboardEvent) {}

  /** Safari sends the confirming Enter after `compositionend` with `isComposing` false, but keyCode 229. */
  belongsToComposition(): boolean {
    return this.event.isComposing || this.event.keyCode === 229;
  }
}

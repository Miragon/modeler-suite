import type { ToastRequest } from "../core/index.js";
import type { ToastHandle } from "../dom/index.js";

interface Offer {
  readonly toast: ToastHandle;
  takeBack(): void;
}

/**
 * Replacing a document clears the canvas's history, so instead of asking first (guide §9) the
 * app keeps the previous document and offers it back: "Board replaced · Undo". One offer at a
 * time; an edit withdraws it, as it would bring the old document back and drop what came after.
 */
export class ReplaceUndo {
  readonly #toast: (request: ToastRequest) => ToastHandle;
  readonly #texts: { readonly replaced: string; readonly undo: string };
  #offer: Offer | undefined;

  constructor(
    toast: (request: ToastRequest) => ToastHandle,
    texts: { readonly replaced: string; readonly undo: string },
  ) {
    this.#toast = toast;
    this.#texts = texts;
  }

  offer(restore: () => void): void {
    this.withdraw();
    const takeBack = (): void => {
      if (this.#offer === offer) this.#offer = undefined;
      restore();
    };
    const offer: Offer = {
      toast: this.#toast({
        status: "info",
        text: this.#texts.replaced,
        action: { label: this.#texts.undo, onSelect: takeBack },
      }),
      takeBack,
    };
    this.#offer = offer;
  }

  isOffered(): boolean {
    return this.#offer !== undefined;
  }

  /** Takes the previous document back without the toast's button (Cmd/Ctrl+Z). */
  takeBack(): void {
    const offer = this.#offer;
    if (!offer) return;
    offer.toast.dismiss();
    offer.takeBack();
  }

  withdraw(): void {
    this.#offer?.toast.dismiss();
    this.#offer = undefined;
  }
}

/** What Forge's context says about an editor frame. */
interface EditorContext {
  extension?: {
    type?: string;
    content?: { id?: string };
    config?: { contentId?: string };
    modal?: { contentId?: string };
  };
}

/**
 * Where an editor frame runs, from Forge's context: the model's own view (custom content), a macro
 * that embeds a model (its settings hold the model's id), or the macro's full screen modal.
 */
export class EditorPlace {
  readonly inModal: boolean;
  readonly inMacro: boolean;
  /** The model the frame shows; a macro whose settings chose none has no model yet. */
  readonly modelId: string | undefined;

  constructor(context: EditorContext) {
    this.inModal = context.extension?.modal !== undefined;
    this.inMacro = context.extension?.type === "macro";
    this.modelId = this.inModal
      ? context.extension?.modal?.contentId
      : this.inMacro
        ? context.extension?.config?.contentId
        : context.extension?.content?.id;
  }

  /** `fullscreen`, `macro` or `content`: the editor page's CSS lays the frame out by it. */
  get layout(): string {
    return this.inModal ? "fullscreen" : this.inMacro ? "macro" : "content";
  }

  /** In a page the model can open larger; its own view fills the content area already. */
  get offersFullScreen(): boolean {
    return this.inMacro || this.inModal;
  }
}

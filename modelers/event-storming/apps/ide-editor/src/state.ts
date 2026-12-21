import type { IdeEditorState } from "@miragon/modeler-shell/ide";

const TYPE_CAPTIONS_KEY = "typeCaptionsVisible";

/** Whether the board shows its type captions, kept in the editor's state. */
export class TypeCaptionsState {
  readonly #state: Pick<IdeEditorState, "read" | "write">;

  constructor(state: Pick<IdeEditorState, "read" | "write">) {
    this.#state = state;
  }

  read(): boolean | undefined {
    const value = this.#state.read(TYPE_CAPTIONS_KEY);
    return typeof value === "boolean" ? value : undefined;
  }

  write(visible: boolean): void {
    this.#state.write(TYPE_CAPTIONS_KEY, visible);
  }
}

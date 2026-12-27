/*
 * Insert example (SPEC 8.2): a blank or skeleton-only document (an empty model, no view, no
 * styles but the C4 colours New writes) becomes the example as one edit; anything else is refused,
 * so it never overwrites the user's work.
 */
import { C4Workspace, type Workspace } from "@miragon/c4-schema-model";
import { parseWorkspace } from "../parse.js";
import type { Draft } from "./draft.js";
import { EditRefused } from "./refusal.js";
import { WorkspaceSkeleton } from "./skeleton.js";

export class ExampleEdit {
  constructor(private readonly draft: Draft) {}

  isSkeletonOnly(): boolean {
    if (this.draft.text.trim() === "") return true;
    const { workspace, sources } = this.draft;
    return (
      this.draft.parse.ok &&
      workspace.elements.length === 0 &&
      workspace.relationships.length === 0 &&
      workspace.views.length === 0 &&
      workspace.opaqueTexts.length === 0 &&
      ExampleEdit.#hasSkeletonStyles(workspace) &&
      sources.deploymentEnvironments().length === 0
    );
  }

  insertExample(exampleText: string): void {
    if (!this.isSkeletonOnly()) {
      EditRefused.refuse(
        "not-allowed",
        "The example goes only into an empty workspace. Open a new diagram first.",
      );
    }
    if (!parseWorkspace(exampleText).ok)
      EditRefused.refuse("verification-failed", "The example doesn't import.");
    const text =
      this.draft.text.trim() !== "" && this.draft.lineBreak === "\r\n"
        ? exampleText.replace(/\r?\n/g, "\r\n")
        : exampleText;
    this.draft.intent.replaceEverything();
    this.draft.intent.check((after) => (after.ok ? undefined : "the example doesn't import"));
    this.draft.replaceText(text);
    this.draft.chooseView(this.draft.catalog().defaultView().key);
  }

  static #hasSkeletonStyles(workspace: Workspace): boolean {
    const { elements, relationships } = workspace.styles;
    if (elements.length === 0 && relationships.length === 0) return true;
    const newWorkspaceStyles = C4Workspace.of(
      parseWorkspace(WorkspaceSkeleton.blank().text()).workspace,
    ).digest().styles;
    return C4Workspace.of(workspace).digest().styles === newWorkspaceStyles;
  }
}

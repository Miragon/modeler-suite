import * as vscode from "vscode";
import { NotationDiagnostics } from "@miragon/modeler-shell/vscode/extension";
import { domainStorytellingNotation } from "@miragon/domain-storytelling-schema-model/notation";

const DIAGNOSTIC_COLLECTION_NAME = "domain-story";

/**
 * The Problems view's `domain-story` collection, each finding at the spot it refers to, held while
 * the story's editor is open. An error keeps the file from opening: the canvas keeps the last valid
 * state, read-only, until the text is fixed (guide §13.5). With a warning the story opens: it names
 * what the canvas leaves out (an activity whose source or target is gone, a newer EGN version). The
 * file keeps that until the first change on the canvas, whose undo brings it back.
 */
export class StoryDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, domainStorytellingNotation, DIAGNOSTIC_COLLECTION_NAME);
  }
}

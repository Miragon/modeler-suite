import * as vscode from "vscode";
import { contextMapsNotation } from "@miragon/context-maps-schema-model/notation";
import { NotationDiagnostics } from "@miragon/modeler-shell/vscode/extension";

/** The `.cm` editor's collection, and the source every finding names in the Problems view. */
const DIAGNOSTIC_COLLECTION_NAME = "context-maps";

/** The `.cm.png` editor's collection: VS Code keeps one collection per name. */
export const PNG_DIAGNOSTIC_COLLECTION_NAME = "context-maps-png";

type Finding = ReturnType<typeof contextMapsNotation.findings>[number];

/** The `.cm` editor's findings, each at the value it is about, while its editor is open. */
export class MapDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, contextMapsNotation, DIAGNOSTIC_COLLECTION_NAME);
  }

  /** At the start of a `.cm.png` file: its bytes are not the text they were found in. */
  static atStart(findings: readonly Finding[]): vscode.Diagnostic[] {
    return findings.map((finding) => {
      const diagnostic = new vscode.Diagnostic(
        new vscode.Range(0, 0, 0, 0),
        finding.message,
        finding.severity === "error"
          ? vscode.DiagnosticSeverity.Error
          : vscode.DiagnosticSeverity.Warning,
      );
      diagnostic.source = DIAGNOSTIC_COLLECTION_NAME;
      diagnostic.code = finding.code;
      return diagnostic;
    });
  }
}

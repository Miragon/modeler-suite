import * as vscode from "vscode";
import { NotationDiagnostics } from "@miragon/modeler-shell/vscode/extension";
import { teamTopologiesNotation } from "@miragon/team-topologies-schema-model/notation";

const DIAGNOSTIC_COLLECTION_NAME = "team-topologies";

export type TopologyDiagnosticsLike = Pick<
  NotationDiagnostics<vscode.Uri, vscode.Range, vscode.Diagnostic>,
  "refresh" | "clear" | "dispose"
>;

/** The notation's findings of a `.tt` / `.ttm.json` text at their place, for the Problems view. */
export class TopologyDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(vscode, teamTopologiesNotation, DIAGNOSTIC_COLLECTION_NAME);
  }
}

/** A `.tt.png` has no lines to point into, so each finding sits at the start of the file. */
export class EmbeddedTopologyDiagnostics extends NotationDiagnostics<
  vscode.Uri,
  vscode.Range,
  vscode.Diagnostic
> {
  constructor() {
    super(
      vscode,
      {
        findings: (text) =>
          teamTopologiesNotation.findings(text).map(({ code, severity, message }) => ({
            code,
            severity,
            message,
            line: 1,
            column: 1,
            endLine: 1,
            endColumn: 1,
          })),
      },
      DIAGNOSTIC_COLLECTION_NAME,
    );
  }
}

import type { Diagnostic } from "@miragon/c4-schema-model";
import { SemanticAnalysis } from "./semantic/index.js";
import { parseCst } from "./syntax/index.js";
import type { ParseResult } from "./types.js";

/** Total: whitespace-only text is the empty workspace; what rejects is in `diagnostics` (SPEC 3.8). */
export function parseWorkspace(text: string): ParseResult {
  const cst = parseCst(text);
  const semantics = new SemanticAnalysis(cst).semantics();
  const diagnostics = [...cst.syntaxDiagnostics, ...semantics.diagnostics].sort(
    (left: Diagnostic, right: Diagnostic) =>
      left.range.start - right.range.start || left.range.end - right.range.end,
  );
  return {
    ok: !diagnostics.some((diagnostic) => diagnostic.rejects),
    text,
    cst,
    workspace: semantics.workspace,
    diagnostics,
    sources: semantics.sources,
  };
}

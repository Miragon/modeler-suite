import type { Diagnostic, Workspace } from "@miragon/c4-schema-model";
import { MESSAGES } from "../syntax/index.js";
import type { Cst } from "../types.js";
import { FinalChecks } from "./checks.js";
import { ModelFinish } from "./finish.js";
import { SourceIndexing, type SemanticSources } from "./sources.js";
import { Build } from "./state.js";
import { ROOT } from "./context.js";
import { StatementWalk } from "./walk.js";

export type {
  DynamicStep,
  GroupSite,
  ReferenceTarget,
  ResolvedReference,
  SemanticSources,
  ViewSite,
} from "./sources.js";
export { SourceIndexing } from "./sources.js";
export interface Semantics {
  readonly workspace: Workspace;
  /** The builder's diagnostics; the syntax tree's come separately. */
  readonly diagnostics: readonly Diagnostic[];
  readonly sources: SemanticSources;
}

/** The semantic analysis of one syntax tree. */
export class SemanticAnalysis {
  readonly #cst: Cst;

  constructor(cst: Cst) {
    this.#cst = cst;
  }

  static #firstLine(text: string): { readonly start: number; readonly end: number } {
    const newline = text.indexOf("\n");
    return { start: 0, end: newline === -1 ? text.length : newline };
  }

  /**
   * SPEC 3.8 rule 2. A file without any workspace, such as a fragment another file includes, gets
   * one diagnostic, not one per line.
   */
  #outsideTheWorkspace(build: Build): void {
    const cst = this.#cst;
    const text = cst.text;
    if (build.workspaceHead.count === 0) {
      if (text.trim() === "") return;
      build.report.reject(
        "workspace-count",
        "There is no workspace block. Structurizr reads a file as workspace { … }: put the model and the views into one.",
        SemanticAnalysis.#firstLine(text),
        () => "workspace",
      );
      return;
    }
    for (const values of build.outside) {
      build.reject(
        values,
        ROOT,
        "Structurizr reads only “workspace” and the directives !const, !var, !include, !script, !plugin, !impliedRelationships and !identifiers outside the workspace block. Move this line into the workspace.",
        { code: "statement-outside-workspace" },
      );
    }
    // A line of only control characters or special spaces has no token here, but Structurizr reads
    // it as a statement and fails on it, so outside the workspace it is a token after the block.
    // The syntax tree reports exactly those lines: it reads them as Structurizr does, after the
    // byte order mark a line may start with and with its continuations joined.
    const statements = cst.nodes.filter((node) => node.kind === "statement");
    for (const diagnostic of cst.syntaxDiagnostics) {
      if (diagnostic.message !== MESSAGES.invisibleLine) continue;
      const { start, end } = diagnostic.range;
      if (statements.some((node) => node.range.start <= start && end <= node.range.end)) continue;
      const line = text.slice(start, end);
      build.report.reject(
        "statement-outside-workspace",
        "This line outside the workspace block holds only control characters or special spaces, and Structurizr fails on it. Remove the line.",
        diagnostic.range,
        () => `outside ${JSON.stringify(line)}`,
      );
    }
  }

  /** The C4 model a syntax tree defines, with the diagnostics of SPEC 3.7 and 3.8 (WP3). */
  semantics(): Semantics {
    const cst = this.#cst;
    const build = new Build(cst.text);
    new StatementWalk(build).walk(cst.nodes);
    this.#outsideTheWorkspace(build);
    const finished = new ModelFinish(build).finish();
    new FinalChecks(build).finalChecks(finished.workspace, finished.relationships);
    return {
      workspace: finished.workspace,
      diagnostics: build.report.finish(),
      sources: new SourceIndexing(build).sourceIndex(finished.workspace, finished.relationships),
    };
  }
}

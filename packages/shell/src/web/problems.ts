import { formatNumber, problemSummary } from "../core/index.js";
import type { ShellHandle } from "../dom/index.js";
import type { DiagramParts } from "./diagram.js";
import { ImportFinding, ImportFindings } from "./import-findings.js";
import type { WebCanvas, WebFinding, WebModelerOptions, WebModelerTexts } from "./types.js";

export interface WebProblemsContext {
  readonly shell: ShellHandle;
  readonly canvas: WebCanvas;
  readonly diagram: DiagramParts;
  readonly texts: WebModelerTexts;
  readonly options: Pick<WebModelerOptions<WebCanvas>, "notation" | "problems">;
}

/**
 * The web app's problems pill and its list: what an import found and, by the app's `problems`
 * mode, what the notation finds in the document as it is now.
 */
export class WebProblems {
  readonly #importFindings = new ImportFindings();
  /** With `problems: "import-and-live"`: what the last import found, kept until the next one. */
  #lastImportFindings: readonly WebFinding[] = [];

  constructor(private readonly context: WebProblemsContext) {}

  /** What the last import found where the app keeps it (`problems: "import-and-live"`), else undefined. */
  keptImportFindings(): readonly WebFinding[] | undefined {
    return this.context.options.problems === "import-and-live"
      ? this.#lastImportFindings
      : undefined;
  }

  /** After an import that found `findings`; resolves to whether a toast pointed at them. */
  imported(findings: readonly WebFinding[], announce: boolean): boolean {
    const { options, diagram } = this.context;
    if (options.problems === "live") return this.#report(this.#liveFindings(), announce);
    if (options.problems === "import-and-live") {
      this.#lastImportFindings = findings;
      return this.#report(this.#importAndLiveFindings(), announce, findings);
    }
    this.#importFindings.imported(findings, (elementId) => diagram.has(elementId));
    return this.#report(findings, announce);
  }

  /** After an edit: an import finding whose element the edit removed goes. */
  edited(): void {
    if (this.context.options.problems !== "import-until-removed") return;
    const { diagram } = this.context;
    const remaining = this.#importFindings.remaining((elementId) => diagram.has(elementId));
    this.#report(remaining, false);
  }

  /** After every change of the document: the live findings follow it. */
  changed(): void {
    const { problems } = this.context.options;
    if (problems === "live") this.#report(this.#liveFindings(), false);
    if (problems === "import-and-live") this.#report(this.#importAndLiveFindings(), false, []);
  }

  /**
   * Findings go to the problems pill and its list. A toast points at what the import found after
   * an import the user started (open, drop, example, link), never after one that restores a
   * document (guide §9); `imported` are those of `findings` the import found.
   */
  #report(
    findings: readonly WebFinding[],
    announce: boolean,
    imported: readonly WebFinding[] = findings,
  ): boolean {
    const { shell, canvas, diagram, texts, options } = this.context;
    const hasElement = (elementId: string): boolean =>
      canvas.canRevealElement ? canvas.canRevealElement(elementId) : diagram.has(elementId);
    const items = findings.map((finding) => new ImportFinding(finding).problemItem(hasElement));
    shell.setProblems(problemSummary(items));
    for (const finding of imported) {
      console.warn(`[${options.notation.id}-import] ${new ImportFinding(finding).consoleLine()}`);
    }
    if (!announce || imported.length === 0) return false;
    const pill = shell.messages.problems(items.length, formatNumber(items.length, shell.lang));
    const errors = imported.filter((finding) => finding.severity === "error").length;
    shell.toast({
      status: "warning",
      text: texts.importedWithProblems(imported.length, pill, {
        errors,
        warnings: imported.length - errors,
      }),
    });
    return true;
  }

  /** The kept import findings, then the notation's findings in the document as it is now. */
  #importAndLiveFindings(): readonly WebFinding[] {
    return [...this.#lastImportFindings, ...this.#liveFindings()];
  }

  #liveFindings(): readonly WebFinding[] {
    return this.context.options.notation.findings(this.context.canvas.exportText());
  }
}

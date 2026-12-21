import * as vscode from "vscode";
import { locateUrlAddresses } from "@miragon/wardley-dsl";
import { wardleyNotation } from "@miragon/wardley-dsl/notation";
import {
  NotationDiagnostics,
  type NotationDocumentLike,
  type NotationFindingLike,
} from "@miragon/modeler-shell/vscode/extension";
import { MapLinks, MAP_LINK_REFUSALS } from "./mapLinks.js";
import type { WorkspaceMaps } from "./workspaceMaps.js";

const WARDLEY_LANGUAGE_ID = "wardley-owm";
/** The collection's name and each diagnostic's source. */
const DIAGNOSTIC_COLLECTION_NAME = "wardley";
const REFRESH_DELAY_MS = 200;

/** Read-only copies (Git diffs, history) would list every problem a second time. */
const IGNORED_SCHEMES: ReadonlySet<string> = new Set(["git", "gitlens", "vscode-scm"]);

/** What the link check needs of `WorkspaceMaps`. */
export type KnownMaps = Pick<WorkspaceMaps, "ready" | "includes" | "onDidChange">;

/** The codes of the links "Open link" refuses or can't follow, beside the parser's codes. */
export const MAP_LINK_FINDING_CODES = {
  /** A link to a file that is no map, or to a map outside the workspace. */
  notAllowed: "map-link-not-allowed",
  /** A link to a map the workspace does not hold. */
  notFound: "map-link-not-found",
} as const;

interface BrokenLink {
  readonly code: string;
  readonly message: string;
}

/** A map whose number of problems changed without a change of its text. */
export interface ProblemCountChange {
  readonly document: vscode.TextDocument;
  readonly count: number;
}

/**
 * Keeps the 'wardley' DiagnosticCollection in step with open map documents: the notation's
 * findings, which are warnings, never errors, since the lenient parser drops a statement it can't
 * read instead of failing the whole map, and the links "Open link" couldn't follow. The text
 * editor shows squiggles and the Problems view lists them even when only the diagram is open.
 */
export class WardleyDiagnostics implements vscode.Disposable {
  private readonly notation: NotationDiagnostics<vscode.Uri, vscode.Range, vscode.Diagnostic>;
  private readonly counts = new Map<string, number>();
  private readonly pending = new Map<string, ReturnType<typeof setTimeout>>();
  private readonly subscriptions: vscode.Disposable[] = [];
  private readonly countChanged = new vscode.EventEmitter<ProblemCountChange>();

  /**
   * Fires for each open map whose links were checked again because a map file appeared or went
   * away, when that changed its number of problems.
   */
  readonly onDidChangeCount = this.countChanged.event;

  /** Without `maps`, only the parser's findings are reported. */
  constructor(maps?: KnownMaps) {
    this.notation = new NotationDiagnostics<vscode.Uri, vscode.Range, vscode.Diagnostic>(
      vscode,
      wardleyNotation,
      DIAGNOSTIC_COLLECTION_NAME,
      maps
        ? { hostFindings: (document) => WardleyDiagnostics.#mapLinkFindings(document, maps) }
        : {},
    );
    this.subscriptions.push(
      vscode.workspace.onDidOpenTextDocument((document) => this.refresh(document)),
      vscode.workspace.onDidChangeTextDocument((event) => this.scheduleRefresh(event.document)),
      vscode.workspace.onDidCloseTextDocument((document) => this.clear(document)),
      this.countChanged,
    );
    if (maps) this.subscriptions.push(maps.onDidChange(() => this.recheckOpenMaps()));
    for (const document of vscode.workspace.textDocuments) this.refresh(document);
  }

  /** Checks `document` now and returns how many problems it has (0 for a document it skips). */
  refresh(document: vscode.TextDocument): number {
    if (!WardleyDiagnostics.#isWardleyDocument(document)) return 0;
    this.cancelPending(document.uri);
    const { count } = this.notation.refresh(document);
    this.counts.set(document.uri.toString(), count);
    return count;
  }

  /**
   * Typing fires a change per keystroke; parse once the user pauses. An open map editor refreshes
   * at once instead (`registerMapEditor`): its canvas imports every change, and the pill counts
   * what the canvas shows.
   */
  scheduleRefresh(document: vscode.TextDocument): void {
    if (!WardleyDiagnostics.#isWardleyDocument(document)) return;
    this.cancelPending(document.uri);
    this.pending.set(
      document.uri.toString(),
      setTimeout(() => this.refresh(document), REFRESH_DELAY_MS),
    );
  }

  count(uri: vscode.Uri): number {
    return this.counts.get(uri.toString()) ?? 0;
  }

  clear(document: vscode.TextDocument): void {
    this.cancelPending(document.uri);
    this.counts.delete(document.uri.toString());
    this.notation.clear(document);
  }

  dispose(): void {
    for (const timer of this.pending.values()) clearTimeout(timer);
    this.pending.clear();
    for (const subscription of this.subscriptions) subscription.dispose();
    this.notation.dispose();
  }

  /** The open maps only: a closed one keeps no problems. */
  private recheckOpenMaps(): void {
    for (const document of vscode.workspace.textDocuments) {
      if (!WardleyDiagnostics.#isWardleyDocument(document)) continue;
      const before = this.count(document.uri);
      const count = this.refresh(document);
      if (count !== before) this.countChanged.fire({ document, count });
    }
  }

  private cancelPending(uri: vscode.Uri): void {
    const key = uri.toString();
    const timer = this.pending.get(key);
    if (timer === undefined) return;
    clearTimeout(timer);
    this.pending.delete(key);
  }

  /** Whether `document` is a Wardley map worth checking (`.wmap`/`.owm` get the language id). */
  static #isWardleyDocument(document: vscode.TextDocument): boolean {
    return document.languageId === WARDLEY_LANGUAGE_ID && !IGNORED_SCHEMES.has(document.uri.scheme);
  }

  static #brokenLink(mapUri: vscode.Uri, address: string, maps: KnownMaps): BrokenLink | undefined {
    const { target, refusal } = new MapLinks(mapUri).resolveMapLink(address);
    switch (refusal) {
      case "notAMap":
        return {
          code: MAP_LINK_FINDING_CODES.notAllowed,
          message: `The link “${address}” doesn't lead to a map. ${MAP_LINK_REFUSALS.notAMap}`,
        };
      case "outsideWorkspace":
        return {
          code: MAP_LINK_FINDING_CODES.notAllowed,
          message: `The linked map “${address}” is outside the workspace. ${MAP_LINK_REFUSALS.outsideWorkspace}`,
        };
      default:
        return maps.includes(target)
          ? undefined
          : {
              code: MAP_LINK_FINDING_CODES.notFound,
              message: `The linked map “${address}” doesn't exist.`,
            };
    }
  }

  /**
   * The relative links of `document` that "Open link" couldn't follow, as warnings under their
   * address: resolved as `openMapLink` resolves them and looked up among the workspace's map files,
   * so the check asks the file system nothing. Web and mail addresses aren't checked, nor is a map
   * outside the workspace, none of whose links opens; nothing is reported until the workspace's
   * maps are known.
   */
  static #mapLinkFindings(
    document: NotationDocumentLike<vscode.Uri>,
    maps: KnownMaps,
  ): NotationFindingLike[] {
    if (!maps.ready || !vscode.workspace.getWorkspaceFolder(document.uri)) return [];
    return locateUrlAddresses(document.getText()).flatMap(({ address, line, start, end }) => {
      if (!MapLinks.isRelativeAddress(address)) return [];
      const broken = WardleyDiagnostics.#brokenLink(document.uri, address, maps);
      return broken
        ? [{ ...broken, severity: "warning", line, column: start + 1, endColumn: end + 1 }]
        : [];
    });
  }
}

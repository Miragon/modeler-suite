import { Topology, type TtDocument } from "@miragon/team-topologies-schema-model";

/** `.tt` is the VS Code extension's default; the picker's accept list is a hint, so names are checked too. */
const ACCEPTED_FILE_NAME = /\.(tt|json)$/i;

export type FileImportFailure = "unreadable" | "not-a-diagram" | "invalid";

export type FileImportResult =
  { ok: true; document: TtDocument } | { ok: false; reason: FileImportFailure; detail: string };

/** Why a file did not open: a name of another type, or what reading it found. */
export class TopologyFileError extends Error {
  readonly reason: FileImportFailure | "not-accepted";

  constructor(reason: FileImportFailure | "not-accepted", detail: string) {
    super(detail);
    this.name = "TopologyFileError";
    this.reason = reason;
  }
}

export class TopologyFile {
  constructor(private readonly file: File) {}

  hasAcceptedName(): boolean {
    return ACCEPTED_FILE_NAME.test(this.file.name);
  }

  async read(): Promise<FileImportResult> {
    let text: string;
    try {
      text = await this.file.text();
    } catch (error) {
      return {
        ok: false,
        reason: "unreadable",
        detail: error instanceof Error ? error.message : String(error),
      };
    }
    return TopologyFile.parseText(text);
  }

  /**
   * The migration fills defaults for any object, so a package.json would wipe the canvas; the guard
   * stays here, since the tt-format checker mirrors the schema model's migration.
   */
  static #looksLikeTeamTopology(data: unknown): boolean {
    if (typeof data !== "object" || data === null || Array.isArray(data)) return false;
    const record = data as Record<string, unknown>;
    const hasCollection = ["nodes", "interactions", "flows", "annotations"].some((key) =>
      Array.isArray(record[key]),
    );
    return (
      hasCollection || (typeof record.version === "number" && typeof record.title === "string")
    );
  }

  static parseText(text: string): FileImportResult {
    let data: unknown;
    try {
      data = JSON.parse(text);
    } catch (error) {
      return {
        ok: false,
        reason: "unreadable",
        detail: error instanceof Error ? error.message : String(error),
      };
    }
    if (!TopologyFile.#looksLikeTeamTopology(data)) {
      return {
        ok: false,
        reason: "not-a-diagram",
        detail: "The JSON has none of nodes, interactions, flows or annotations.",
      };
    }
    try {
      return { ok: true, document: Topology.parse(text).document };
    } catch (error) {
      return {
        ok: false,
        reason: "invalid",
        detail: error instanceof Error ? error.message : String(error),
      };
    }
  }
}

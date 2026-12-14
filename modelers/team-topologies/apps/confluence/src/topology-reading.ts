import { ModelOutline } from "@miragon/modeler-confluence/server";
import {
  INTERACTION_MODE_SPECS,
  TEAM_TYPES,
  TEAM_TYPE_SPECS,
  parseDocument,
  type ParseResult,
  type Position,
  type Size,
} from "@miragon/team-topologies-schema-model";

interface Placed {
  position: Position;
  size: Size;
}

/**
 * A diagram's `.tt` text (JSON), read once: what the schema refuses, and what a reader sees in the
 * diagram (the teams by type, each interaction with the teams its shape lies on).
 */
export class TopologyReading {
  readonly #parsed: ParseResult;

  constructor(text: string) {
    this.#parsed = TopologyReading.#parse(text);
  }

  static #parse(text: string): ParseResult {
    try {
      return parseDocument(text.trim() === "" ? {} : JSON.parse(text));
    } catch (error) {
      return { ok: false, error: String(error), issues: [{ path: [], message: String(error) }] };
    }
  }

  findings(): string[] {
    if (this.#parsed.ok) return [];
    return this.#parsed.issues.map(
      (issue) => `${issue.path.join(".") || "(root)"}: ${issue.message}`,
    );
  }

  teams(): string[] {
    if (!this.#parsed.ok) return [];
    const { nodes } = this.#parsed.document;
    return TEAM_TYPES.flatMap((type) => {
      const names = nodes.filter((node) => node.type === type).map(TopologyReading.#name);
      return names.length > 0 ? [`${TEAM_TYPE_SPECS[type].label}: ${names.join(", ")}`] : [];
    });
  }

  /** An interaction is a shape on the teams' boundary: the teams it overlaps are its parties. */
  interactions(): string[] {
    if (!this.#parsed.ok) return [];
    const { nodes, interactions } = this.#parsed.document;
    return interactions.map((interaction) => {
      const mode = INTERACTION_MODE_SPECS[interaction.mode].label;
      const parties = nodes.filter((node) => TopologyReading.#overlap(node, interaction));
      const between =
        parties.length > 0 ? ` between ${parties.map(TopologyReading.#name).join(" and ")}` : "";
      const label = interaction.label ? ` (${interaction.label})` : "";
      return `${mode}${between}${label}`;
    });
  }

  /** A team without a label still shows up, so the outline leaves no gap in a list of names. */
  static #name(node: { label: string }): string {
    return node.label.trim() || "(unnamed team)";
  }

  static #overlap(a: Placed, b: Placed): boolean {
    return (
      a.position.x < b.position.x + b.size.width &&
      b.position.x < a.position.x + a.size.width &&
      a.position.y < b.position.y + b.size.height &&
      b.position.y < a.position.y + a.size.height
    );
  }

  outline(): ModelOutline {
    const sections = [
      { title: "Teams", lines: this.teams() },
      { title: "Interactions", lines: this.interactions() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }
}

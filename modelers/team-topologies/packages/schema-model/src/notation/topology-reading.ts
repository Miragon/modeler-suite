import { ModelOutline, type Finding } from "@miragon/modeler-api";
import { INTERACTION_MODE_SPECS, TEAM_TYPE_SPECS } from "../notation.js";
import { Topology } from "../topology.js";
import { TEAM_TYPES } from "../types.js";
import { TextProblems } from "./text-problems.js";

/** A place in a text, its line and column counted from 1. */
interface TextPosition {
  readonly line: number;
  readonly column: number;
}

/**
 * A diagram's `.tt` text (JSON), read once: what makes it no valid diagram or loses something on
 * the canvas, and what a reader sees in the diagram (the teams by type, each interaction with the
 * teams its shape lies on).
 */
export class TopologyReading {
  readonly #text: string;
  readonly #topology: Topology | undefined;

  constructor(text: string) {
    this.#text = text;
    this.#topology = TopologyReading.#parse(text);
  }

  static #parse(text: string): Topology | undefined {
    try {
      return Topology.parse(text);
    } catch {
      return undefined;
    }
  }

  /** Each problem of the text with its code and its range in the text. */
  findings(): Finding[] {
    const lineStarts = [0];
    for (
      let offset = this.#text.indexOf("\n");
      offset >= 0;
      offset = this.#text.indexOf("\n", offset + 1)
    ) {
      lineStarts.push(offset + 1);
    }
    const positionOf = (offset: number): TextPosition => {
      const clamped = Math.min(offset, this.#text.length);
      let line = lineStarts.length - 1;
      while (lineStarts[line]! > clamped) line -= 1;
      return { line: line + 1, column: clamped - lineStarts[line]! + 1 };
    };
    return new TextProblems(this.#text).all().map(({ code, severity, message, offset, length }) => {
      const start = positionOf(offset);
      const end = positionOf(offset + length);
      return {
        code,
        severity,
        message,
        line: start.line,
        column: start.column,
        endLine: end.line,
        endColumn: end.column,
      };
    });
  }

  #teams(): string[] {
    const topology = this.#topology;
    if (!topology) return [];
    return TEAM_TYPES.flatMap((type) => {
      const names = topology.teamsOfType(type).map(TopologyReading.#name);
      return names.length > 0 ? [`${TEAM_TYPE_SPECS[type].label}: ${names.join(", ")}`] : [];
    });
  }

  /** An interaction is a shape on the teams' boundary: the teams it overlaps are its parties. */
  #interactions(): string[] {
    const topology = this.#topology;
    if (!topology) return [];
    return topology.document.interactions.map((interaction) => {
      const mode = INTERACTION_MODE_SPECS[interaction.mode].label;
      const parties = topology.partiesOf(interaction);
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

  outline(): ModelOutline {
    const sections = [
      { title: "Teams", lines: this.#teams() },
      { title: "Interactions", lines: this.#interactions() },
    ];
    return new ModelOutline(sections.filter((section) => section.lines.length > 0));
  }
}

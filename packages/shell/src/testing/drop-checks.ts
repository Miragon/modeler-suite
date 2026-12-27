import { type Size } from "../core/index.js";
import { BoxComparison } from "./geometry.js";
import type { DropZoneFacts } from "./drop-facts.js";

/**
 * The drop zone as a drag over the page left it.
 */
export class DropState {
  readonly #facts: DropZoneFacts;

  constructor(facts: DropZoneFacts) {
    this.#facts = facts;
  }

  /** One drag state of guide §9: drag-over, drop forbidden, or a drag the drop zone leaves alone. */
  problems(expected: ExpectedDrop, context: string, container: Size): string[] {
    const facts = this.#facts;
    const problems: string[] = [];
    const zone = facts.zone;
    const over = facts.events.filter((event) => event.type === "dragover");
    if (expected === "none") {
      if (facts.state !== null)
        problems.push(`drop-zone: ${context} sets data-drop="${facts.state}"; it is no file drag`);
      if (zone?.visible) problems.push(`drop-zone: ${context} shows the drop zone`);
      if (over.some((event) => event.defaultPrevented))
        problems.push(
          `drop-zone: ${context} is prevented; the drop zone leaves non-file drags alone`,
        );
      return problems;
    }
    if (facts.state !== expected) {
      problems.push(
        `drop-zone: ${context} sets data-drop="${facts.state ?? ""}", expected "${expected}" (guide §9)`,
      );
    }
    if (facts.events.some((event) => !event.defaultPrevented && event.type !== "dragleave")) {
      problems.push(`drop-zone: ${context} is not prevented, so the browser would open the file`);
    }
    const effect = expected === "over" ? "copy" : "none";
    for (const event of over) {
      if (event.dropEffect !== effect)
        problems.push(
          `drop-zone: ${context} has dropEffect "${event.dropEffect}", expected "${effect}"`,
        );
    }
    if (!zone?.visible) return [...problems, `drop-zone: ${context} shows no drop zone (guide §9)`];
    problems.push(
      ...new BoxComparison(zone.box, container)
        .mismatches({ name: "drop-zone", expected: { left: 12, top: 12, right: 12, bottom: 12 } })
        .map((problem) => `${problem} (${context})`),
    );
    if (zone.ariaHidden !== "true")
      problems.push('drop-zone: the overlay lacks aria-hidden="true"');
    const fill =
      expected === "over"
        ? ["--cd-ui-hover", facts.roles.hover]
        : ["--cd-ui-danger-flaeche", facts.roles.dangerFlaeche];
    const border =
      expected === "over"
        ? ["--cd-ui-interaktion", facts.roles.interaktion]
        : ["--cd-ui-danger", facts.roles.danger];
    if (zone.background !== fill[1]) {
      problems.push(
        `drop-zone: ${context} fills ${zone.background}, expected ${fill[0]} (${fill[1]}) (guide §9)`,
      );
    }
    if (
      zone.borderStyle !== "dashed" ||
      zone.borderWidth !== "2px" ||
      zone.borderColor !== border[1]
    ) {
      problems.push(
        `drop-zone: ${context} has a ${zone.borderWidth} ${zone.borderStyle} ${zone.borderColor} border, expected 2px dashed ${border[0]} (${border[1]}) (guide §9)`,
      );
    }
    if (!facts.chip?.text) {
      problems.push(`drop-zone: ${context} shows no chip text (guide §9)`);
    } else if (facts.chip.background !== facts.roles.flaecheHoch) {
      problems.push(
        `drop-zone: the chip fills ${facts.chip.background}, expected --cd-ui-flaeche-hoch (${facts.roles.flaecheHoch})`,
      );
    }
    return problems;
  }
}

// ---- dropZone ----

export type ExpectedDrop = "over" | "forbidden" | "none";

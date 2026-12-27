import { describe, expect, test } from "vitest";
import { notationConformanceCases, registerNotationConformance } from "../src/conformance.js";
import {
  mergeItemsById,
  MergeConflictError,
  ModelOutline,
  type Finding,
  type NotationDescriptor,
} from "../src/index.js";

/**
 * A line notation for the kit's own test: `title <text>`, then one `<id>=<label>` per element.
 * A line of another shape is kept and reported as a finding.
 */
interface Element {
  readonly id: string;
  readonly label: string;
}

class LineModel {
  private constructor(
    readonly title: string,
    readonly elements: readonly Element[],
    readonly findings: readonly Finding[],
  ) {}

  static read(text: string): LineModel {
    let title = "";
    const elements: Element[] = [];
    const findings: Finding[] = [];
    text.split("\n").forEach((line, index) => {
      if (line.trim() === "") return;
      const titled = /^title (.*)$/.exec(line);
      const element = /^(\w+)=(.*)$/.exec(line);
      if (titled) title = titled[1] ?? "";
      else if (element) elements.push({ id: element[1] ?? "", label: element[2] ?? "" });
      else
        findings.push({
          code: "line-unknown",
          severity: "warning",
          line: index + 1,
          message: "not an element",
          text: line,
        });
    });
    return new LineModel(title, elements, findings);
  }

  write(): string {
    return (
      [`title ${this.title}`, ...this.elements.map((e) => `${e.id}=${e.label}`)].join("\n") + "\n"
    );
  }

  withElements(elements: readonly Element[]): LineModel {
    return new LineModel(this.title, elements, this.findings);
  }
}

const EXAMPLE_CONTENT = "a=Order placed\nb=Order shipped\n";

const lineNotation: NotationDescriptor = {
  id: "lines",
  name: "Line model",
  collectionName: "Line models",
  fileSuffixes: [".lines"],
  themes: ["light", "dark"],
  exampleText: `title Orders\n${EXAMPLE_CONTENT}`,
  newModelText: (title) => `title ${title.replace(/\s+/g, " ").trim()}\n`,
  withExampleInserted: (text) =>
    `${text}${text === "" || text.endsWith("\n") ? "" : "\n"}${EXAMPLE_CONTENT}`,
  merge(base, external, draft) {
    const [baseModel, externalModel, draftModel] = [base, external, draft].map(LineModel.read) as [
      LineModel,
      LineModel,
      LineModel,
    ];
    const merged = mergeItemsById(baseModel.elements, externalModel.elements, draftModel.elements);
    if (merged.conflictingIds) throw new MergeConflictError(merged.conflictingIds, "both changed");
    return draftModel.withElements(merged.merged ?? []).write();
  },
  findings: (text) => LineModel.read(text).findings,
  outline: (text) =>
    new ModelOutline([
      { title: "Elements", lines: LineModel.read(text).elements.map((element) => element.label) },
    ]),
};

describe("the notation kit on a notation that keeps its laws", () => {
  registerNotationConformance(lineNotation, test);
});

describe("the notation kit on notations that break one law each", () => {
  const saboteurs: Record<string, Partial<NotationDescriptor>> = {
    "the example and a new model read without a finding": { exampleText: "%%\n" },
    "a new model is written as the notation writes it": {
      newModelText: (title) => `title  ${title}`,
    },
    "inserting the example keeps what the text held": {
      withExampleInserted: () => EXAMPLE_CONTENT,
    },
    "every finding has a code, a line and a message, and a range counted from 1": {
      findings: (text) =>
        text.includes("¶") ? [{ code: "Bad", severity: "warning", line: 0, message: "" }] : [],
    },
    "the outline of the example names what it holds": { outline: () => new ModelOutline([]) },
    "a merge without a change on one side returns the other side": {
      merge: (base) => `${base}x=extra\n`,
    },
    "the file suffixes start with a dot": { fileSuffixes: ["storm"] },
    "the canvas draws in light, and in no theme twice": { themes: ["dark", "light"] },
  };

  test("has a saboteur for every case", () => {
    expect(
      notationConformanceCases()
        .map((notationCase) => notationCase.name)
        .sort(),
    ).toEqual(Object.keys(saboteurs).sort());
  });

  test.each(notationConformanceCases().map((notationCase) => [notationCase.name, notationCase]))(
    "%s fails",
    (name, notationCase) => {
      const broken = { ...lineNotation, ...saboteurs[name] } as NotationDescriptor;
      expect(() => notationCase.run(broken)).toThrow(/notation conformance/);
    },
  );

  test.each([
    ["keeps the last synced text", (base: string) => base],
    ["drops the outside change", (_base: string, _external: string, draft: string) => draft],
    ["drops the draft", (_base: string, external: string) => external],
  ])("a merge that %s fails the merge case", (_what, merge) => {
    const mergeCase = notationConformanceCases().find((notationCase) =>
      notationCase.name.startsWith("a merge without a change"),
    );
    expect(() => mergeCase?.run({ ...lineNotation, merge })).toThrow(/notation conformance/);
  });
});

import type { NotationDescriptor } from "../notation.js";

export interface NotationConformanceCase {
  readonly name: string;
  run(notation: NotationDescriptor): void;
}

const FINDING_CODE = /^[a-z0-9]+(-[a-z0-9]+)+$/;
const DAMAGED_TEXTS: readonly string[] = ["this is not a model ¶\n", "{\n", "\u0000"];
const TITLE = "Quarterly review: what changed?";

/**
 * The expectations of one notation case on a notation's descriptor.
 */
class NotationCaseCheck {
  constructor(
    private readonly caseName: string,
    private readonly notation: NotationDescriptor,
  ) {}

  /** The entries of `before` that `after` no longer holds, counted as often as they are there. */
  static lostEntries(before: readonly string[], after: readonly string[]): string[] {
    const left = [...after];
    return before.filter((entry) => {
      const index = left.indexOf(entry);
      if (index === -1) return true;
      left.splice(index, 1);
      return false;
    });
  }

  fail(detail: string): never {
    throw new Error(`modeler-api notation conformance "${this.caseName}": ${detail}`);
  }

  expectNoFinding(text: string, what: string): void {
    const findings = this.notation.findings(text);
    if (findings.length > 0) this.fail(`${what} has findings: ${JSON.stringify(findings)}`);
  }

  /** Every line of the outline, with its section, as often as it is there. */
  outlineEntries(text: string): string[] {
    return this.notation
      .outline(text)
      .sections.flatMap((section) => section.lines.map((line) => `${section.title}: ${line}`));
  }
}

const examplesCase: NotationConformanceCase = {
  name: "the example and a new model read without a finding",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    check.expectNoFinding(notation.exampleText, "the example");
    const newModel = notation.newModelText(TITLE);
    check.expectNoFinding(newModel, "a new model");
    check.expectNoFinding(
      notation.withExampleInserted(""),
      "the example inserted into an empty text",
    );
    check.expectNoFinding(
      notation.withExampleInserted(newModel),
      "the example inserted into a new model",
    );
  },
};

const newModelCase: NotationConformanceCase = {
  name: "a new model is written as the notation writes it",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    const newModel = notation.newModelText(TITLE);
    const merged = notation.merge(newModel, newModel, newModel);
    if (merged !== newModel) {
      check.fail(
        `merging a new model with itself rewrote it: ${JSON.stringify(newModel)} became ${JSON.stringify(merged)}`,
      );
    }
    check.expectNoFinding(
      notation.newModelText("A title\nwith a second line // and a comment"),
      "a new model whose title has a line break and a comment marker",
    );
  },
};

/**
 * Read through the model, not the text, so a format that nests (a JSON document, a Structurizr
 * workspace) keeps its laws as a line format does: the title and every outline entry stay, and the
 * example adds entries.
 */
const insertedExampleCase: NotationConformanceCase = {
  name: "inserting the example keeps what the text held",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    const newModel = notation.newModelText(TITLE);
    const inserted = notation.withExampleInserted(newModel);
    if (!inserted.includes(TITLE)) {
      check.fail(`the text lost its title ${JSON.stringify(TITLE)}`);
    }
    const entries = check.outlineEntries(inserted);
    const lostOfNewModel = NotationCaseCheck.lostEntries(check.outlineEntries(newModel), entries);
    if (lostOfNewModel.length > 0) {
      check.fail(`the outline lost ${JSON.stringify(lostOfNewModel)}`);
    }
    if (entries.length <= check.outlineEntries(newModel).length) {
      check.fail(`inserting the example added nothing to the outline`);
    }
  },
};

const findingsCase: NotationConformanceCase = {
  name: "every finding has a code, a line and a message, and a range counted from 1",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    for (const text of DAMAGED_TEXTS) {
      for (const finding of notation.findings(text)) {
        const what = `a finding in ${JSON.stringify(text)}`;
        if (!FINDING_CODE.test(finding.code)) {
          check.fail(
            `${what} has the code ${JSON.stringify(finding.code)}, not <subject>-<problem>`,
          );
        }
        if (!Number.isInteger(finding.line) || finding.line < 1) {
          check.fail(`${what} is on line ${finding.line}, not a line counted from 1`);
        }
        if (finding.severity !== "error" && finding.severity !== "warning") {
          check.fail(`${what} has the severity ${JSON.stringify(finding.severity)}`);
        }
        if (finding.message.trim() === "") check.fail(`${what} has no message`);
        const range = [finding.column, finding.endLine, finding.endColumn];
        if (range.some((value) => value !== undefined && (!Number.isInteger(value) || value < 1))) {
          check.fail(`${what} has a range ${JSON.stringify(range)} not counted from 1`);
        }
        const endLine = finding.endLine ?? finding.line;
        if (endLine < finding.line) check.fail(`${what} ends on a line before its start`);
      }
    }
  },
};

const outlineCase: NotationConformanceCase = {
  name: "the outline of the example names what it holds",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    const lines = notation
      .outline(notation.exampleText)
      .sections.flatMap((section) => section.lines);
    if (lines.length === 0) check.fail("the example's outline has no line");
    notation.outline(notation.newModelText(TITLE));
  },
};

const mergeIdentityCase: NotationConformanceCase = {
  name: "a merge without a change on one side returns the other side",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    const holds = (text: string) => notation.outline(text).markdownLines().join("\n");
    const base = notation.exampleText;
    const newModel = notation.newModelText(TITLE);
    const draft = notation.withExampleInserted(newModel);
    if (holds(notation.merge(base, base, base)) !== holds(base)) {
      check.fail("merging the example with itself changed what it holds");
    }
    if (holds(notation.merge(newModel, newModel, draft)) !== holds(draft)) {
      check.fail("a merge with a change in the draft alone does not hold the draft");
    }
    if (holds(notation.merge(newModel, draft, newModel)) !== holds(draft)) {
      check.fail("a merge with an outside change alone does not hold the outside text");
    }
    check.expectNoFinding(notation.merge(draft, draft, draft), "a merge of a text with itself");
  },
};

const suffixesCase: NotationConformanceCase = {
  name: "the file suffixes start with a dot",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    for (const suffix of notation.fileSuffixes) {
      if (!/^\.[\w.-]+$/.test(suffix)) check.fail(`${JSON.stringify(suffix)} is no file suffix`);
    }
  },
};

const themesCase: NotationConformanceCase = {
  name: "the canvas draws in light, and in no theme twice",
  run(notation) {
    const check = new NotationCaseCheck(this.name, notation);
    if (notation.themes[0] !== "light") {
      check.fail(`the themes ${JSON.stringify(notation.themes)} do not start with light`);
    }
    if (new Set(notation.themes).size !== notation.themes.length) {
      check.fail(`the themes ${JSON.stringify(notation.themes)} name one twice`);
    }
  },
};

/** Every case a notation descriptor must pass, in the order they run. */
export function notationConformanceCases(): readonly NotationConformanceCase[] {
  return [
    examplesCase,
    newModelCase,
    insertedExampleCase,
    findingsCase,
    outlineCase,
    mergeIdentityCase,
    suffixesCase,
    themesCase,
  ];
}

/**
 * Binds every notation case to a (name, fn) test runner. None of them needs a DOM: they run in the
 * format package's own unit tests.
 */
export function registerNotationConformance(
  notation: NotationDescriptor,
  test: (name: string, fn: () => void) => unknown,
): void {
  for (const notationCase of notationConformanceCases()) {
    test(`notation conformance: ${notationCase.name}`, () => notationCase.run(notation));
  }
}

import { isMergeConflict, type ModelTextMerge } from "../merge.js";

export interface DisjointMergeFixture {
  /** names the fixture in the kit's error messages */
  name: string;
  external: string;
  draft: string;
  /** the exact text the merge returns, with both sides' changes */
  merged: string;
}

export interface ConflictingMergeFixture {
  /** names the fixture in the kit's error messages */
  name: string;
  external: string;
  draft: string;
}

export interface MergeFixtures {
  /** the text both sides start from, canonical (`exportText` output) */
  base: string;
  /** an outside change and a draft that touch different elements; at least one */
  disjoint: DisjointMergeFixture[];
  /** two different changes of one element, or a change against its removal; at least one */
  conflicting: ConflictingMergeFixture[];
  /** texts the modeler rejects on import; `[]` when it rejects none (a lenient line DSL) */
  invalidTexts: string[];
  /** throws when the modeler rejects the text: `importText` of a fresh instance, or its parser */
  parse(text: string): unknown;
}

export interface MergeConformanceCase {
  name: string;
  run(merge: ModelTextMerge, fixtures: MergeFixtures): void;
}

/**
 * The expectations of one merge case on a notation's merge and its fixtures.
 */
class MergeCaseCheck {
  private constructor(
    private readonly caseName: string,
    private readonly fixtures: MergeFixtures,
  ) {}

  /** the check of a case on fixtures with a disjoint and a conflicting change */
  static of(caseName: string, fixtures: MergeFixtures): MergeCaseCheck {
    const check = new MergeCaseCheck(caseName, fixtures);
    if (fixtures.disjoint.length === 0) check.fail("the fixtures need a disjoint change");
    if (fixtures.conflicting.length === 0) check.fail("the fixtures need a conflicting change");
    return check;
  }

  fail(detail: string): never {
    throw new Error(`modeler-api merge conformance "${this.caseName}": ${detail}`);
  }

  expectText(actual: string, expected: string, what: string): void {
    if (actual !== expected) {
      this.fail(`${what}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
    }
  }

  expectConflict(attempt: () => string, what: string): void {
    let merged: string;
    try {
      merged = attempt();
    } catch (error) {
      if (isMergeConflict(error)) return;
      this.fail(`${what} threw ${String(error)}, not a MergeConflictError`);
    }
    this.fail(`${what} returned ${JSON.stringify(merged)} instead of a MergeConflictError`);
  }

  everyChangedText(): Array<{ name: string; text: string }> {
    return [...this.fixtures.disjoint, ...this.fixtures.conflicting].flatMap((fixture) => [
      { name: `${fixture.name} (external)`, text: fixture.external },
      { name: `${fixture.name} (draft)`, text: fixture.draft },
    ]);
  }
}

export function mergeConformanceCases(): MergeConformanceCase[] {
  return [
    {
      name: "M1: an unchanged outside keeps the draft",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        for (const { name, text } of check.everyChangedText()) {
          check.expectText(merge(fixtures.base, fixtures.base, text), text, name);
        }
      },
    },
    {
      name: "M1: an unchanged draft takes the outside",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        for (const { name, text } of check.everyChangedText()) {
          check.expectText(merge(fixtures.base, text, fixtures.base), text, name);
        }
      },
    },
    {
      name: "M1: the same change on both sides is kept once",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        for (const { name, text } of check.everyChangedText()) {
          check.expectText(merge(fixtures.base, text, text), text, name);
        }
      },
    },
    {
      name: "M2: changes to different elements are both kept",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        for (const fixture of fixtures.disjoint) {
          const merged = merge(fixtures.base, fixture.external, fixture.draft);
          check.expectText(merged, fixture.merged, fixture.name);
          try {
            fixtures.parse(merged);
          } catch (error) {
            check.fail(`${fixture.name}: the merged text does not parse: ${String(error)}`);
          }
        }
      },
    },
    {
      name: "M3: two changes of one element conflict",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        for (const fixture of fixtures.conflicting) {
          check.expectConflict(
            () => merge(fixtures.base, fixture.external, fixture.draft),
            fixture.name,
          );
          check.expectConflict(
            () => merge(fixtures.base, fixture.draft, fixture.external),
            `${fixture.name} with the sides swapped`,
          );
        }
      },
    },
    {
      name: "M4: a text that does not parse conflicts",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        const [disjoint] = fixtures.disjoint as [DisjointMergeFixture];
        for (const invalid of fixtures.invalidTexts) {
          check.expectConflict(
            () => merge(fixtures.base, invalid, disjoint.draft),
            "an invalid outside text",
          );
          check.expectConflict(
            () => merge(fixtures.base, disjoint.external, invalid),
            "an invalid draft",
          );
        }
      },
    },
    {
      name: "M5: the result is deterministic",
      run(merge, fixtures) {
        const check = MergeCaseCheck.of(this.name, fixtures);
        for (const fixture of fixtures.disjoint) {
          const first = merge(fixtures.base, fixture.external, fixture.draft);
          const second = merge(fixtures.base, fixture.external, fixture.draft);
          check.expectText(second, first, `${fixture.name}, merged twice`);
        }
      },
    },
  ];
}

/**
 * Binds every merge case to a (name, fn) test runner. Unlike the modeler cases, none of them is
 * optional and none needs a DOM: a modeler that hands a host a merge runs all of them.
 */
export function registerMergeConformance(
  merge: ModelTextMerge,
  fixtures: MergeFixtures,
  test: (name: string, fn: () => void) => unknown,
): void {
  for (const mergeCase of mergeConformanceCases()) {
    test(`conformance: ${mergeCase.name}`, () => mergeCase.run(merge, fixtures));
  }
}

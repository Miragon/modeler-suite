import type { ConformanceCase, ConformanceHarness } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, JsonSnapshot } from "./support.js";

/**
 * A text the modeler has to reject without a trace, and how a finding names it.
 */
class Probe {
  constructor(
    readonly label: string,
    readonly text: string,
  ) {}

  describe(): string {
    const excerpt = this.text.length > 40 ? `${this.text.slice(0, 40)}…` : this.text;
    return `${this.label} (${JSON.stringify(excerpt)})`;
  }

  /**
   * damaged forms of every canonical text — what a host re-imports while a peer is still typing
   * (cut mid-way, the last character missing) or after a transport glitch (a trailing NUL) — plus
   * the harness's own probeTexts. Cuts fall on code points, never inside a surrogate pair;
   * duplicates are dropped so each input runs once
   */
  static allOf(harness: ConformanceHarness): Probe[] {
    const probes: Probe[] = [];
    harness.canonicalTexts.forEach((text, index) => {
      const source = `canonicalTexts[${index}]`;
      const codePoints = Array.from(text);
      const cut = (length: number): string => codePoints.slice(0, length).join("");
      probes.push(
        new Probe(`the first half of ${source}`, cut(Math.floor(codePoints.length / 2))),
        new Probe(`the first third of ${source}`, cut(Math.floor(codePoints.length / 3))),
        new Probe(`${source} without its last character`, cut(codePoints.length - 1)),
        new Probe(`${source} followed by a NUL character`, `${text}\u0000`),
      );
    });
    (harness.probeTexts ?? []).forEach((text, index) =>
      probes.push(new Probe(`probeTexts[${index}]`, text)),
    );
    const seen = new Set<string>();
    return probes.filter((probe) => {
      if (seen.has(probe.text)) return false;
      seen.add(probe.text);
      return true;
    });
  }
}

export const rejectedImportCases: readonly ConformanceCase[] = [
  {
    name: "L7: a rejected import leaves no trace",
    async run(harness) {
      const kit = HarnessUnderTest.of(harness);
      if (harness.invalidTexts === undefined) {
        return {
          skipped: "invalidTexts is undefined — pass [] if the notation has no non-importable text",
        };
      }
      if (harness.invalidTexts.length === 0) return;
      const modeler = await harness.create();
      const subject = ModelerUnderTest.of(modeler);
      try {
        const text = kit.firstText();
        await modeler.importText(text);
        const beforeEdit = modeler.exportText();
        // with undo history on the stack: a rejected import must leave it intact too (an engine
        // that erases history BEFORE parsing does not)
        if (harness.undo) {
          await harness.mutate(modeler);
          await kit.settle();
        }
        const doc = modeler.exportText();
        const ids = subject.sortedIds();
        for (const bad of harness.invalidTexts) {
          let rejected = false;
          const { calls } = await kit.changeEvents(modeler, () =>
            modeler.importText(bad).then(
              () => undefined,
              () => {
                rejected = true;
              },
            ),
          );
          if (!rejected)
            Violation.raise("importText resolved for a non-importable input — it must REJECT");
          if (calls > 0) Violation.raise("a rejected import fired onContentChanged");
          if (modeler.exportText() !== doc)
            Violation.raise(
              "a rejected import changed the document — the previous state must stay intact",
            );
          if (ids && !new JsonSnapshot(ids).sameAs(subject.sortedIds())) {
            Violation.raise(
              "a rejected import changed the rendered elements — the canvas must keep the previous document",
            );
          }
        }
        if (harness.undo) {
          await harness.undo(modeler);
          if (modeler.exportText() !== beforeEdit) {
            Violation.raise(
              "a rejected import erased the undo history — the previous document's history must stay intact",
            );
          }
        }
      } finally {
        modeler.destroy();
      }
    },
  },
  {
    name: "L7: the modeler stays usable after a rejected import",
    async run(harness) {
      const kit = HarnessUnderTest.of(harness);
      if (harness.invalidTexts === undefined) {
        return {
          skipped: "invalidTexts is undefined — pass [] if the notation has no non-importable text",
        };
      }
      const bad = harness.invalidTexts[0];
      if (bad === undefined) return;
      const modeler = await harness.create();
      const subject = ModelerUnderTest.of(modeler);
      try {
        await modeler.importText(kit.firstText());
        await modeler.importText(bad).then(
          () => Violation.raise("importText resolved for a non-importable input — it must REJECT"),
          () => undefined,
        );
        const next = kit.secondText();
        await subject.importOrFail(next, "the next VALID import after a rejection did not render");
        if (modeler.exportText() !== next)
          Violation.raise("the next valid import after a rejection did not replace the document");
        const before = modeler.exportText();
        const { calls } = await kit.changeEvents(modeler, () => harness.mutate(modeler));
        if (calls === 0)
          Violation.raise(
            "a user mutation after a rejected import fired no onContentChanged (wedged)",
          );
        if (subject.exportOrFail("after a mutation that followed a rejected import") === before) {
          Violation.raise("a user mutation after a rejected import did not apply (wedged)");
        }
        if (harness.undo) {
          await harness.undo(modeler);
          subject.exportOrFail("after an undo that followed a rejected import");
        }
      } finally {
        modeler.destroy();
      }
    },
  },
  {
    name: "L7: every rejection of a derived probe leaves no trace",
    async run(harness) {
      const kit = HarnessUnderTest.of(harness);
      const base = kit.firstText();
      const modeler = await harness.create();
      const subject = ModelerUnderTest.of(modeler);
      try {
        await modeler.importText(base);
        const baseline = subject.exportOrFail("after importing canonicalTexts[0]");
        const baseIds = subject.sortedIds();
        let previous: Probe | undefined;
        const reimportBase = async (): Promise<void> => {
          if (previous === undefined) return;
          const after = `after importing ${previous.describe()}`;
          await subject.importOrFail(base, `the next valid import ${after} did not render`);
          const doc = subject.exportOrFail(`on the next valid import ${after}`);
          if (
            doc !== baseline ||
            (baseIds && !new JsonSnapshot(baseIds).sameAs(subject.sortedIds()))
          ) {
            Violation.raise(`the next valid import ${after} did not replace the document (wedged)`);
          }
        };
        const mutateAndExpectApplied = async (): Promise<string> => {
          await harness.mutate(modeler);
          await kit.settle();
          const doc = subject.exportOrFail("after a user mutation");
          if (doc === baseline) {
            Violation.raise(
              previous === undefined
                ? "the harness mutation did not change the export — the case proves nothing"
                : `a user mutation after importing ${previous.describe()} did not apply (wedged)`,
            );
          }
          return doc;
        };
        for (const probe of Probe.allOf(harness)) {
          await reimportBase();
          // a document WITH undo history: a rejection must keep both
          const doc = await mutateAndExpectApplied();
          const ids = subject.sortedIds();
          const what = `importText(${probe.describe()})`;
          let rejected = false;
          const { calls } = await kit.changeEvents(modeler, () =>
            modeler.importText(probe.text).then(
              () => undefined,
              () => {
                rejected = true;
              },
            ),
          );
          if (rejected) {
            if (calls > 0)
              Violation.raise(`a rejected ${what} fired onContentChanged ${calls}x (L7)`);
            if (subject.exportOrFail(`after a rejected ${what}`) !== doc) {
              Violation.raise(
                `a rejected ${what} changed the document — the previous state must stay intact (L7)`,
              );
            }
            if (ids && !new JsonSnapshot(ids).sameAs(subject.sortedIds())) {
              Violation.raise(
                `a rejected ${what} changed the rendered elements — the canvas must keep the previous document (L7)`,
              );
            }
            if (harness.undo) {
              await harness.undo(modeler);
              if (
                subject.exportOrFail(`after an undo that followed a rejected ${what}`) !== baseline
              ) {
                Violation.raise(
                  `a rejected ${what} erased the undo history — the previous document's history must stay intact (L7)`,
                );
              }
            }
          } else {
            if (calls > 0)
              Violation.raise(
                `${what} resolved and fired onContentChanged ${calls}x — an import is silent (L1)`,
              );
            subject.exportOrFail(`after ${what} resolved (L6)`);
          }
          previous = probe;
        }
        await reimportBase();
        await mutateAndExpectApplied();
      } finally {
        modeler.destroy();
      }
    },
  },
];

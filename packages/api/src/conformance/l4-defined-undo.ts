import type { ConformanceCase } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, JsonSnapshot } from "./support.js";

export const definedUndoCase: ConformanceCase = {
  name: "L4: undo directly after an import is a no-op",
  async run(harness) {
    const kit = HarnessUnderTest.of(harness);
    if (!harness.undo) return { skipped: "undo is undefined — the notation declares no undo" };
    const first = harness.canonicalTexts[0];
    const second = harness.canonicalTexts[1];
    if (first === undefined || second === undefined || first === second) {
      Violation.raise(
        "the L4 case needs TWO DISTINCT canonicalTexts — with one, stale undo is undetectable",
      );
    }
    const modeler = await harness.create();
    const subject = ModelerUnderTest.of(modeler);
    try {
      await modeler.importText(first);
      await harness.mutate(modeler);
      await harness.mutate(modeler);
      // leg 1 — GUARANTEED id coincidence: re-import the mutated document itself. A stale
      // diagram-js stack whose revert removes the created shape by id is a silent no-op on any
      // other document and deletes a re-imported element on this one — the tt drift as it really
      // bites
      const mutated = modeler.exportText();
      await modeler.importText(mutated);
      const baselineSame = modeler.exportText();
      const idsSame = subject.sortedIds();
      const { calls } = await kit.changeEvents(modeler, () => harness.undo!(modeler));
      if (calls > 0)
        Violation.raise(
          "undo directly after importText fired onContentChanged — history housekeeping is not a change",
        );
      if (
        modeler.exportText() !== baselineSame ||
        (idsSame && !new JsonSnapshot(idsSame).sameAs(subject.sortedIds()))
      ) {
        Violation.raise(
          "undo after importText removed a re-imported element by id coincidence (stale history applied)",
        );
      }
      // leg 2 — a DIFFERENT document replaces the doc; a snapshot-restoring stale stack would
      // resurrect the previous one
      await harness.mutate(modeler);
      await modeler.importText(second);
      const baseline = modeler.exportText();
      await harness.undo(modeler);
      await harness.undo(modeler); // drain a stale multi-entry history too
      if (modeler.exportText() !== baseline) {
        Violation.raise(
          "undo after importText mutated the freshly imported document (stale history applied)",
        );
      }
    } finally {
      modeler.destroy();
    }
  },
};

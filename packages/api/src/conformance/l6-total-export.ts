import type { ConformanceCase } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";

export const totalExportCases: readonly ConformanceCase[] = [
  {
    name: "L6: export is total after imports, user mutations and undo",
    async run(harness) {
      const kit = HarnessUnderTest.of(harness);
      const modeler = await harness.create();
      const subject = ModelerUnderTest.of(modeler);
      try {
        await modeler.importText(kit.firstText());
        for (const mutation of kit.userMutations()) {
          await mutation.run(modeler);
          subject.exportOrFail(`after ${mutation.name}`);
        }
        if (harness.undo) {
          await harness.undo(modeler);
          subject.exportOrFail("after an undo");
        }
      } finally {
        modeler.destroy();
      }
    },
  },
  {
    name: "L6: foreign content survives an import → export round-trip",
    async run(harness) {
      const kit = HarnessUnderTest.of(harness);
      if (harness.foreignTexts === undefined) {
        return {
          skipped: "foreignTexts is undefined — pass [] if the notation has no foreign form",
        };
      }
      if (harness.foreignTexts.length === 0) return;
      const modeler = await harness.create();
      try {
        await kit.foreignRoundTrips(modeler, "");
      } finally {
        modeler.destroy();
      }
    },
  },
];

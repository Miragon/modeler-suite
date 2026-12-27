import type { ConformanceCase } from "./harness.js";
import { Violation } from "./support.js";

export const canonicalFixpointCases: readonly ConformanceCase[] = [
  {
    name: "L2: canonical texts are byte fixpoints of import → export",
    async run(harness) {
      if (harness.canonicalTexts.length === 0)
        Violation.raise("harness provides no canonicalTexts");
      const modeler = await harness.create();
      try {
        for (const text of harness.canonicalTexts) {
          await modeler.importText(text);
          const out = modeler.exportText();
          if (out !== text)
            Violation.raise(
              `export after import differs from the canonical input:\n--- in\n${text}\n--- out\n${out}`,
            );
          if (modeler.exportText() !== out)
            Violation.raise("exportText is not deterministic — two exports of one document differ");
        }
      } finally {
        modeler.destroy();
      }
    },
  },
  {
    name: "L2: canonicalization of loose input is idempotent",
    async run(harness) {
      if (harness.looseTexts === undefined)
        return { skipped: "looseTexts is undefined — pass [] if the notation has no loose form" };
      if (harness.looseTexts.length === 0) return;
      const modeler = await harness.create();
      try {
        for (const text of harness.looseTexts) {
          await modeler.importText(text);
          const canonical = modeler.exportText();
          await modeler.importText(canonical);
          const again = modeler.exportText();
          if (again !== canonical)
            Violation.raise("canonicalization is not idempotent on loose input");
        }
      } finally {
        modeler.destroy();
      }
    },
  },
];

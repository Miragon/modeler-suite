import { apiVersionsCompatible, type CollaborativeModeler, MODELER_API_VERSION } from "../index.js";
import type { ConformanceCase } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, Bound } from "./support.js";

const PRE_IMPORT_CALL_BOUND_MS = 2000;

export const instanceCases: readonly ConformanceCase[] = [
  {
    name: "meta declares the notation, editability and a compatible apiVersion",
    async run(harness) {
      const modeler = await harness.create();
      try {
        if (!modeler.meta.notation) Violation.raise("meta.notation is empty");
        if (modeler.meta.editable !== true)
          Violation.raise("create() must return an EDITABLE modeler (meta.editable === true)");
        if (!apiVersionsCompatible(modeler.meta.apiVersion, MODELER_API_VERSION)) {
          Violation.raise(
            `apiVersion ${modeler.meta.apiVersion} is not compatible with ${MODELER_API_VERSION}`,
          );
        }
      } finally {
        modeler.destroy();
      }
    },
  },
  {
    name: "calls before the first import never wedge the instance",
    async run(harness) {
      const kit = HarnessUnderTest.of(harness);
      const modeler = await harness.create();
      const subject = ModelerUnderTest.of(modeler);
      let control: CollaborativeModeler | undefined;
      try {
        // what these return without a document is the modeler's choice — only the instance has to
        // survive them
        try {
          modeler.exportText();
        } catch {
          // a throw before the first import is allowed
        }
        await new Bound(PRE_IMPORT_CALL_BOUND_MS).race(
          Promise.resolve()
            .then(() => harness.mutate(modeler))
            .catch(() => undefined),
          undefined,
        );
        await kit.settle();
        control = await harness.create();
        const texts = harness.canonicalTexts.length > 0 ? harness.canonicalTexts.slice(0, 2) : [""];
        let last = "";
        for (const [index, text] of texts.entries()) {
          const source = `canonicalTexts[${index}]`;
          // the oracle is a fresh instance's export of the same text: this case isolates the
          // pre-import calls — a non-canonical serializer fails L2, not here
          await control.importText(text);
          const expected = ModelerUnderTest.of(control).exportOrFail(
            `after importing ${source} into a fresh instance`,
          );
          await subject.importOrFail(
            text,
            `importText(${source}) rejected on an instance that ran exportText() and a user command before its first import (wedged)`,
          );
          last = subject.exportOrFail(
            `after importing ${source} into an instance used before its first import`,
          );
          if (last !== expected) {
            Violation.raise(
              `importText(${source}) on an instance that ran exportText() and a user command before its first import did not render that document:\n--- expected (a fresh instance's export)\n${expected}\n--- got\n${last}`,
            );
          }
        }
        const { calls } = await kit.changeEvents(modeler, () => harness.mutate(modeler));
        if (calls === 0) {
          Violation.raise(
            "a user mutation fired no onContentChanged on an instance used before its first import (wedged)",
          );
        }
        if (
          subject.exportOrFail(
            "after a user mutation on an instance used before its first import",
          ) === last
        ) {
          Violation.raise(
            "a user mutation did not apply on an instance used before its first import (wedged)",
          );
        }
      } finally {
        modeler.destroy();
        control?.destroy();
      }
    },
  },
];

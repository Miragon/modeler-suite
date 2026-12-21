import type { ConformanceCase } from "./harness.js";
import { HarnessUnderTest } from "./harness-under-test.js";
import { ModelerUnderTest } from "./modeler-under-test.js";
import { Violation, JsonSnapshot, UNKNOWN_ELEMENT_ID } from "./support.js";

export const viewerCase: ConformanceCase = {
  name: "viewer (when shipped): read-only, silent, canonical, fits, reveals, keeps foreign content, unshaken by a rejected import",
  async run(harness) {
    const kit = HarnessUnderTest.of(harness);
    if (!harness.createReadonly)
      return { skipped: "createReadonly is undefined — the package ships no viewer mount" };
    const viewer = await harness.createReadonly();
    const viewerSubject = ModelerUnderTest.of(viewer);
    try {
      if (viewer.meta.editable !== false)
        Violation.raise("createReadonly() must return a viewer (meta.editable === false)");
      viewerSubject.viewStateBeforeImport("viewer");
      let calls = 0;
      const off = viewer.onContentChanged(() => {
        calls += 1;
      });
      try {
        for (const text of harness.canonicalTexts) {
          await viewerSubject.importOrFail(text, "the viewer rejected a canonical text");
          if (viewerSubject.exportOrFail("on the viewer") !== text)
            Violation.raise("the viewer's export is not the canonical text");
        }
        const doc = viewer.exportText();
        const ids = viewerSubject.sortedIds();
        if (viewer.elements) {
          const firstId = viewer.elements.list()[0]?.id;
          if (firstId !== undefined) {
            const deliveries: string[][] = [];
            const offSelection = viewer.elements.onSelection((selected) =>
              deliveries.push([...selected]),
            );
            if (viewer.elements.reveal(firstId) !== true)
              Violation.raise("the viewer's reveal(known id) must return true");
            await kit.settle();
            if (!deliveries.some((delivery) => delivery.includes(firstId)))
              Violation.raise("the viewer's reveal delivered no selection containing the id");
            if (!viewer.elements.selection().includes(firstId))
              Violation.raise("the viewer's selection() does not contain the revealed id");
            offSelection();
          }
          if (viewer.elements.reveal(UNKNOWN_ELEMENT_ID) !== false)
            Violation.raise("the viewer's reveal(unknown id) must return false");
        }
        for (const bad of harness.invalidTexts ?? []) {
          await viewer.importText(bad).then(
            () => Violation.raise("the viewer resolved a non-importable input — it must REJECT"),
            () => undefined,
          );
          if (viewer.exportText() !== doc)
            Violation.raise("a rejected import changed the viewer's document");
          if (ids && !new JsonSnapshot(ids).sameAs(viewerSubject.sortedIds()))
            Violation.raise("a rejected import changed the viewer's rendered elements");
        }
        await kit.foreignRoundTrips(viewer, "the viewer's ");
        if (harness.viewState !== undefined) {
          const text = await kit.importContentText(viewer);
          const fitted = viewer.getViewState();
          new JsonSnapshot(fitted).assertFinite("on the viewer after import");
          viewer.setViewState(harness.viewState);
          const applied = viewer.getViewState();
          if (new JsonSnapshot(applied).sameAs(fitted))
            Violation.raise("the viewer's setViewState had no effect");
          await viewer.importText(text);
          if (!new JsonSnapshot(viewer.getViewState()).sameAs(fitted))
            Violation.raise("the viewer's import must leave the view fitted (L5)");
          viewer.setViewState(applied);
          if (!new JsonSnapshot(viewer.getViewState()).sameAs(applied))
            Violation.raise("setting the viewer's own readback did not yield that readback");
        }
        await kit.settle();
        if (calls > 0)
          Violation.raise(
            `the viewer fired onContentChanged ${calls}x — a viewer never changes content`,
          );
      } finally {
        off();
      }
    } finally {
      viewer.destroy();
      viewer.destroy();
    }
  },
};

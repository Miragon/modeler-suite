import { expect, test } from "vitest";
import geistUrl from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import geistMonoUrl from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import {
  LONG_ANNOTATION_TEXT,
  drawnLabelLines,
  expectFilledLikeATextBox,
  renderedModeler,
} from "./support/label-lines.js";
import { Topology } from "@miragon/team-topologies-schema-model";

async function loadFace(family: string, url: string): Promise<void> {
  const face = new FontFace(family, `url(${url})`, { weight: "100 900" });
  window.document.fonts.add(face);
  await face.load();
  await window.document.fonts.ready;
}

// A host often loads Geist only after the diagram is drawn, so the first wrap reads the widths of a
// fallback font. Geist Mono stands in for that fallback under the family's second name, 'Geist': far
// wider than Geist on every platform. This file is a page of its own, so the faces stay in it.
test("labels wrap by Geist's widths once Geist has loaded after the first drawing", async () => {
  await loadFace("Geist", geistMonoUrl);
  const { modeler, destroy } = renderedModeler({
    ...Topology.empty().document,
    annotations: [
      {
        id: "ann_long",
        text: LONG_ANNOTATION_TEXT,
        position: { x: 40, y: 40 },
        size: { width: 200, height: 110 },
      },
    ],
  });
  try {
    const linesInTheFallback = drawnLabelLines(modeler, "ann_long").length;

    await loadFace("Geist Variable", geistUrl);

    const lines = drawnLabelLines(modeler, "ann_long");
    expect(lines.length).toBeLessThan(linesInTheFallback);
    expectFilledLikeATextBox(lines, 200 - 16);
  } finally {
    destroy();
  }
});

import "../../src/style/domain-storytelling.css";

import geistUrl from "@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url";
import geistMonoUrl from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import type CommandStack from "diagram-js/lib/command/CommandStack";
import { EXAMPLE_DOCUMENT } from "@miragon/domain-storytelling-schema-model";
import { expect, test } from "vitest";
import { mounts } from "./support/mount.js";

const LONG_NAME = "Reserves seats, prints tickets, answers questions";

async function loadFace(family: string, url: string): Promise<void> {
  const face = new FontFace(family, `url(${url})`, { weight: "100 900" });
  document.fonts.add(face);
  await face.load();
  await document.fonts.ready;
}

function linesOf(container: HTMLElement, id: string): string[] {
  return [...container.querySelectorAll(`[data-element-id="${id}"] .djs-label tspan`)].map(
    (line) => line.textContent,
  );
}

// Geist Mono stands in for the fallback under the family's second name, 'Geist': far wider than
// Geist on every platform. This file is a page of its own, so the faces stay in it.
test("labels wrap by Geist's widths once Geist has loaded after the first drawing", async () => {
  await loadFace("Geist", geistMonoUrl);
  const modeler = mounts.modeler();
  let changes = 0;
  try {
    await modeler.importText(EXAMPLE_DOCUMENT.replace("Cashier", LONG_NAME));
    const text = modeler.exportText();
    modeler.onContentChanged(() => (changes += 1));
    const { container } = modeler.diagram;
    const inTheFallback = linesOf(container, "shape_cashier");

    await loadFace("Geist Variable", geistUrl);

    await expect
      .poll(() => linesOf(container, "shape_cashier").length)
      .toBeLessThan(inTheFallback.length);
    expect(modeler.exportText()).toBe(text);
    expect(changes).toBe(0);
    expect(modeler.diagram.get<CommandStack>("commandStack").canUndo()).toBe(false);
  } finally {
    mounts.unmountAll();
  }
  expect(mounts.reportedErrors()).toEqual([]);
});

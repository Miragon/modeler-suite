import { describe, expect, it } from "vitest";
import { buildWebShell, clearWebPage, useSerializingPage } from "../../test/support/probe-page.js";
import { DropProbes } from "./drop-facts.js";
import { KitPage } from "./kit-page.js";

describe("DropProbes in the web app", () => {
  const page = useSerializingPage(clearWebPage);

  it("dispatches synthetic file drags and records the drop effect the page sets", async () => {
    const root = buildWebShell();
    const seen: Array<{ type: string; kinds: string[]; files: string[] }> = [];
    const listener = (event: Event) => {
      const transfer = (event as DragEvent).dataTransfer!;
      seen.push({
        type: event.type,
        kinds: [...transfer.items].map((item) => `${item.kind}:${item.type}`),
        files: [...transfer.files].map((file) => file.name),
      });
      event.preventDefault();
      transfer.dropEffect = "copy";
      root.setAttribute("data-drop", "over");
    };
    for (const type of ["dragenter", "dragover", "drop"]) window.addEventListener(type, listener);
    document.elementFromPoint = () => root;
    try {
      const facts = await KitPage.of(page).inPage(DropProbes.dragProbe, {
        root: ".cd-shell",
        files: [{ name: "board.json", type: "application/json", text: "{}" }],
        strings: ["text"],
        steps: ["dragenter", "dragover", "drop"],
      });
      expect(facts?.state).toBe("over");
      expect(facts?.events).toEqual([
        { type: "dragenter", defaultPrevented: true, dropEffect: "copy" },
        { type: "dragover", defaultPrevented: true, dropEffect: "copy" },
        { type: "drop", defaultPrevented: true, dropEffect: "copy" },
      ]);
      expect(seen[0]).toEqual({
        type: "dragenter",
        kinds: ["file:application/json", "string:text/plain"],
        files: ["board.json"],
      });
      expect(facts?.zone).toMatchObject({
        visible: true,
        box: { left: 12, top: 12, width: 1256, height: 876 },
        ariaHidden: "true",
      });
      expect(facts?.chip?.text).toBe("Drop file here");
      expect(Object.keys(facts?.roles ?? {})).toEqual([
        "hover",
        "interaktion",
        "dangerFlaeche",
        "danger",
        "flaecheHoch",
      ]);
      expect(root.querySelector('[data-modeler-shell-conformance="role-probe"]')).toBeNull();
    } finally {
      for (const type of ["dragenter", "dragover", "drop"])
        window.removeEventListener(type, listener);
      delete (document as { elementFromPoint?: unknown }).elementFromPoint;
    }
    await expect(
      KitPage.of(page).inPage(DropProbes.dragProbe, { root: ".nothing", files: [], steps: [] }),
    ).resolves.toBeNull();
  });
});

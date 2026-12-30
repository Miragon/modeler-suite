import {
  EMPTY_DOCUMENT,
  EXAMPLE_DOCUMENT,
  STARTER_ICON_SET,
  newModelText,
} from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import { CANONICAL_TEXTS, LEGACY_TEXTS } from "./support/stories.js";
import { mounts } from "./support/mount.js";

/**
 * The schema model writes its texts with egon-core's `newStoryDocumentText` and keeps its example
 * as text; these tests pin them to the bytes egon-core's `exportText()` writes, so a new story is
 * not changed by the first save.
 */
describe("the schema model's texts against egon-core", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  async function roundTrip(text: string): Promise<string> {
    const modeler = mounts.modeler();
    let changes = 0;
    modeler.onContentChanged(() => (changes += 1));
    await modeler.importText(text);
    expect(changes).toBe(0);
    return modeler.exportText();
  }

  it.each([
    ["a plain title", "Buying a ticket"],
    ["no title", ""],
    ["quotes, backslashes and markup", 'The "best" \\ <seat>'],
    ["Unicode beyond the BMP", "Kinokarte 🎟️ für Zoë"],
    ["a title that folds", "Buying\na\u2028ticket\u0085 "],
  ])("newModelText with %s is what egon-core exports after importing it", async (_what, title) => {
    const text = newModelText(title);
    expect(await roundTrip(text)).toBe(text);
  });

  it("EMPTY_DOCUMENT and EXAMPLE_DOCUMENT are what egon-core exports after importing them", async () => {
    expect(await roundTrip(EMPTY_DOCUMENT)).toBe(EMPTY_DOCUMENT);
    expect(await roundTrip(EXAMPLE_DOCUMENT)).toBe(EXAMPLE_DOCUMENT);
  });

  it("the starter icons are what egon-core exports after a host loaded them", async () => {
    const modeler = mounts.modeler();
    await modeler.importText('{"domainStory":{"businessObjects":[]}}');
    modeler.extensions.loadIcons(STARTER_ICON_SET);
    expect(modeler.exportText()).toBe(EMPTY_DOCUMENT);
  });

  it("a new story offers egon.io's nine starter icons in the palette", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(newModelText("Buying a ticket"));
    const { actors, workObjects } = STARTER_ICON_SET;
    const actions = [
      ...modeler.diagram.container.querySelectorAll(
        ".djs-palette :is([data-group='actor'], [data-group='workObject']) [data-action]",
      ),
    ].map((entry) => entry.getAttribute("data-action"));
    expect(actions).toEqual([
      ...Object.keys(actors).map((name) => `domainStory-actor${name}`),
      ...Object.keys(workObjects).map((name) => `domainStory-workObject${name}`),
    ]);
    expect(actions).toHaveLength(9);
  });

  it.each([[""], [" "], ["\n"], ["\r\n\t  "]])(
    "imports the blank text %j as the empty story, silently and without a warning",
    async (blank) => {
      const modeler = mounts.modeler();
      await modeler.importText(EXAMPLE_DOCUMENT);
      let changes = 0;
      modeler.onContentChanged(() => (changes += 1));
      const result = await modeler.importText(blank);
      expect(result.warnings ?? []).toEqual([]);
      expect(modeler.exportText()).toBe(EMPTY_DOCUMENT);
      expect(modeler.contentBounds()).toBeUndefined();
      expect(changes).toBe(0);
    },
  );

  it("still rejects a text that only starts blank", async () => {
    const modeler = mounts.modeler();
    await expect(modeler.importText(" {")).rejects.toThrow();
  });

  it("exports the kit's canonical texts byte for byte, and makes the legacy stories canonical", async () => {
    for (const text of CANONICAL_TEXTS) expect(await roundTrip(text)).toBe(text);
    for (const text of LEGACY_TEXTS) {
      const exported = await roundTrip(text);
      expect(await roundTrip(exported)).toBe(exported);
    }
  });

  // Miragon/egon-core#395, fixed in 0.6.0: a group in a group whose own reference is stale went
  // to the root on import, so the next save dropped its membership.
  it("keeps a group in a group whose own group is gone", async () => {
    const group = (id: string, x: number, parent: string) => ({
      id,
      type: "domainStory:group",
      name: "",
      x,
      y: x,
      width: 400 - 2 * x,
      height: 300 - 2 * x,
      parent,
    });
    const text = JSON.stringify({
      iconSet: STARTER_ICON_SET,
      domainStory: {
        businessObjects: [
          group("shape_head", 0, "shape_deleted"),
          group("shape_acct", 20, "shape_head"),
          {
            id: "shape_clerk",
            type: "domainStory:actorPerson",
            name: "",
            x: 60,
            y: 60,
            parent: "shape_head",
          },
        ],
        title: "",
        description: "",
        version: "4.0.0",
      },
    });
    const exported = JSON.parse(await roundTrip(text)) as {
      domainStory: { businessObjects: { id: string; parent?: string }[] };
    };
    const parentOf = (id: string) =>
      exported.domainStory.businessObjects.find((element) => element.id === id)?.parent;
    expect(parentOf("shape_head")).toBeUndefined();
    expect(parentOf("shape_acct")).toBe("shape_head");
    expect(parentOf("shape_clerk")).toBe("shape_head");
  });
});

import { ICON_CATALOGUE, newModelText } from "@miragon/domain-storytelling-schema-model";
import { afterEach, describe, expect, it } from "vitest";
import type { IconSanitizer } from "../../src/story-icons/IconArtwork.js";
import { mounts } from "./support/mount.js";

/** Lucide "truck", an icon drawn with lines alone. */
const LINES =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11"/></svg>';

/**
 * Drift guard for what "Icons…" takes of egon-core beside its API: the service
 * `domainStoryIconSanitizer`, which stores and paints artwork, and the bytes it leaves alone.
 */
describe("StoryIconSet.sync: egon-core's artwork behind the icons", () => {
  afterEach(() => {
    mounts.unmountAll();
    expect(mounts.reportedErrors()).toEqual([]);
  });

  const sanitizer = () => mounts.modeler().diagram.get<IconSanitizer>("domainStoryIconSanitizer");

  it("stores every icon of the catalogue byte for byte, so no file changes by its icons", async () => {
    const modeler = mounts.modeler();
    await modeler.importText(newModelText(""));
    const icons = Object.fromEntries(ICON_CATALOGUE.map(({ name, artwork }) => [name, artwork]));
    modeler.extensions.loadIcons({ actors: icons, workObjects: icons });
    const { actors, workObjects } = modeler.extensions.getIcons();
    expect(Object.entries(actors)).toEqual(Object.entries(icons));
    expect(Object.entries(workObjects)).toEqual(Object.entries(icons));
  });

  it("leaves an empty svg where nothing is safe to draw", () => {
    const empty = sanitizer().sanitize('<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>');
    expect(empty).toMatch(/^<svg [^>]*(\/>|><\/svg>)$/);
  });

  it("paints fills only, so the catalogue holds filled icons: one drawn with lines becomes a blob", () => {
    const drawn = sanitizer().prepareForRendering(LINES, "rgb(1, 2, 3)");
    expect(drawn).toMatch(/<svg[^>]* fill="rgb\(1, 2, 3\)"/);
    expect(drawn).toContain('stroke="currentColor"');
    for (const { name, artwork } of ICON_CATALOGUE)
      expect(sanitizer().prepareForRendering(artwork, "rgb(1, 2, 3)"), name).toContain(
        'fill="rgb(1, 2, 3)"',
      );
  });
});

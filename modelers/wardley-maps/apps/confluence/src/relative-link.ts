import type { EditorPlatform } from "@miragon/modeler-confluence";

const MAP_FILE_NAME = /(?:^|\/)([^/]+)\.(?:wmap|owm)$/i;

/**
 * Follows a link to another map's file. Confluence holds no files, so the link leads to the map of
 * the same space whose title is the file's name, and a flag says so when there is none.
 */
export async function openRelativeMapLink(
  platform: EditorPlatform,
  address: string,
): Promise<void> {
  const title = MAP_FILE_NAME.exec(address)?.[1];
  if (title === undefined) {
    platform.flags.show(
      "info",
      `"${address}" is not a map. Only .wmap and .owm files open from a map link.`,
    );
    return;
  }
  try {
    if (await platform.openModelTitled(title)) return;
    platform.flags.show(
      "info",
      `Confluence holds no files, and no Wardley map in this space is titled "${title}".`,
    );
  } catch (error) {
    console.error("wardley-maps-confluence: looking up a linked map failed", error);
    platform.flags.show(
      "error",
      `Couldn't look for the Wardley map "${title}" in this space. Try again in a moment.`,
    );
  }
}

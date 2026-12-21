/** What the app calls a map nobody named, and the error a map file that can't be read throws. */

/** Titles the app or the model assign on their own; they say nothing about the map. */
export const PLACEHOLDER_TITLES: readonly string[] = ["Untitled Map", "New map"];

/** An error whose message is written for the user. */
export class MapFileError extends Error {
  override readonly name = "MapFileError";
}

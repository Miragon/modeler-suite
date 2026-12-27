import type { PictureKind, WebModelerTexts } from "@miragon/modeler-shell/web";
import { TopologyFileError } from "./io/json";

/** The app's name, as index.html's static <title> has it. */
const APP_NAME = "Miragon Modeler for Team Topologies";

/** The tab's name: the diagram's (guide §5.4: the web app's title names the file), else the app's. */
export class TabTitle {
  constructor(private readonly appName = APP_NAME) {}

  of(diagramTitle: string | undefined): string {
    const title = diagramTitle?.trim();
    return title ? `${title} · ${this.appName}` : this.appName;
  }
}

export const TOPOLOGY_TEXTS: Partial<WebModelerTexts> = Object.freeze({
  brokenLink:
    "This shared link is incomplete or damaged, so its diagram couldn't be opened. Ask the sender for a new link.",
  linkCopiedTooLong:
    "Link copied. It's very long and may break in some chat apps. Share the JSON file instead if it doesn't open.",
  openFailed: (fileName: string, error: unknown) => {
    const name = `“${fileName}”`;
    if (!(error instanceof TopologyFileError)) {
      return "Couldn't display this diagram, so your current one stays. Details in the console.";
    }
    return {
      "not-accepted": `Can't open ${name}. Choose a .tt or .ttm.json file.`,
      unreadable: `Couldn't read ${name}. Check that the file contains a valid diagram.`,
      "not-a-diagram": `${name} doesn't contain a Team Topologies diagram. Choose a .tt or .ttm.json file.`,
      invalid: `Couldn't open ${name} because the diagram in it is invalid. Details in the console.`,
    }[error.reason];
  },
  opened: (fileName: string) => `Opened “${fileName}”`,
  // The kind of file, as the app names its exports, rather than the file's name.
  exported: (fileName: string) => {
    if (fileName.endsWith(".png")) return "PNG exported";
    if (fileName.endsWith(".svg")) return "SVG exported";
    return "JSON exported";
  },
  exportedInSystemFont: () => "PNG exported in a system font. Geist couldn't be embedded.",
  exportingPicture: (kind: PictureKind) => (kind === "svg" ? undefined : "Exporting PNG…"),
  pictureNotExported: (kind: PictureKind) =>
    kind === "svg"
      ? "Couldn't export the SVG. Try again, or export as JSON."
      : "Couldn't create the PNG. Try again, or export as SVG.",
  textNotExported: () => "Couldn't export the JSON file. Try again.",
  storedUnreadable:
    "Your autosaved diagram was damaged and couldn't be restored. Details in the console.",
});

export const STORAGE_FULL_TEXT =
  "Browser storage is full, so autosave is paused. Export your diagram as JSON to keep it safe.";

import type { WebModelerTexts } from "./types.js";

/**
 * The web app's texts for a notation.
 */
export class DefaultWebTexts {
  constructor(
    private readonly notationName: string,
    private readonly documentNoun: string,
  ) {}

  static #capitalized(text: string): string {
    return text.charAt(0).toUpperCase() + text.slice(1);
  }

  /** The web app's texts for a notation, its own words over the defaults. */
  with(overrides: Partial<WebModelerTexts> = {}): WebModelerTexts {
    const { notationName, documentNoun } = this;
    const linkNotCopied =
      overrides.linkNotCopied ?? "Couldn't copy the link. Copy it from the address bar instead.";
    return {
      replaced: `${DefaultWebTexts.#capitalized(documentNoun)} replaced`,
      undo: "Undo",
      linkCopied: "Link copied",
      linkNotCopied,
      linkNotCreated: linkNotCopied,
      brokenLink: `Couldn't read the ${documentNoun} in this link. Check that you copied the whole link.`,
      linkNotOpened: () =>
        `Couldn't open the ${documentNoun} in this link. Check that it contains a valid ${notationName}.`,
      openFailed: (fileName) =>
        `Couldn't read “${fileName}”. Check that it contains a valid ${notationName}.`,
      exported: (fileName) => `Exported ${fileName}.`,
      exportedInSystemFont: (fileName) =>
        `Exported ${fileName} in a system font. Geist couldn't be embedded.`,
      pictureNotExported: (kind) =>
        kind === "svg"
          ? `Couldn't export the ${documentNoun} as SVG. Try again.`
          : `Couldn't export the ${documentNoun} as PNG. Try again, or export it as SVG.`,
      textNotExported: (fileName) => `Couldn't export ${fileName}. Try again.`,
      importedWithProblems: (count, pillLabel) =>
        `Imported with ${count === 1 ? "1 warning" : `${count} warnings`}. Details under “${pillLabel}” bottom left.`,
      storedUnreadable: `Couldn't restore the ${documentNoun} of your last visit. Start a new diagram or open a file.`,
      storeRefused: `Couldn't keep the ${documentNoun} in this browser: its storage is full. Export it to keep it safe.`,
      ...overrides,
    };
  }
}

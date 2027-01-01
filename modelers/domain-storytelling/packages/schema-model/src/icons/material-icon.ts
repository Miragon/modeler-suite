/** An icon of Material Icons as the catalogue holds it: what stands between the `<svg>` tags. */
export interface MaterialIcon {
  /** The icon's name in a story file: egon.io's name where egon.io has the same icon. */
  readonly name: string;
  /** Its name in Material Icons. */
  readonly material: string;
  /** Other words a search finds it by. */
  readonly keywords: string;
  readonly geometry: string;
}

/** An icon as Material Icons ships it, which egon-core's sanitizer keeps byte for byte. */
export class MaterialArtwork {
  constructor(private readonly icon: MaterialIcon) {}

  svg(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24">${this.icon.geometry}</svg>`;
  }
}

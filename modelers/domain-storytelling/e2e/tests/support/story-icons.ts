import { expect, type Locator, type Page } from "@playwright/test";

const TRIANGLE =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M12 3 2 21h20z"/></svg>';

/** The "Icons…" dialog, opened from the menu of either host. */
export class StoryIconsPage {
  readonly dialog: Locator;

  constructor(
    private readonly page: Page,
    private readonly openMenu: () => Promise<Locator>,
  ) {
    this.dialog = page.getByRole("dialog", { name: "Icons" });
  }

  async open(): Promise<void> {
    const dropdown = await this.openMenu();
    await dropdown.getByRole("menuitem", { name: "Icons…" }).click();
    await this.dialog.waitFor();
  }

  category(name: "Actors" | "Work objects"): Locator {
    return this.dialog.getByRole("radio", { name });
  }

  button(name: string): Locator {
    return this.dialog.getByRole("button", { name, exact: true });
  }

  search(): Locator {
    return this.dialog.getByRole("searchbox", { name: "Add icons" });
  }

  /** The names in the palette's list, in their order. */
  rows(): Locator {
    return this.dialog
      .getByRole("list", { name: "In the palette" })
      .getByRole("listitem")
      .locator(".story-icon-name");
  }

  /** Through the browser's file dialog, as a user chooses the file. */
  async chooseFile(name: string, source = TRIANGLE): Promise<void> {
    const chooser = this.page.waitForEvent("filechooser");
    await this.button("Choose SVG file…").click();
    await (
      await chooser
    ).setFiles({ name, mimeType: "image/svg+xml", buffer: Buffer.from(source) });
  }

  /** `part` of the form is in sight: the form scrolls under a footer that stays. */
  async expectAboveFooter(part: Locator): Promise<void> {
    await expect(part).toBeInViewport({ ratio: 1 });
    const footer = (await this.dialog.locator(".story-dialog-footer").boundingBox())!;
    const { y, height } = (await part.boundingBox())!;
    expect(y + height).toBeLessThanOrEqual(footer.y);
  }

  async apply(): Promise<void> {
    await this.button("Apply").click();
  }

  /** An entry of the canvas's palette. */
  paletteEntry(name: string): Locator {
    return this.page.locator(`.djs-palette .entry[aria-label="${name}"]`);
  }
}

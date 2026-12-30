import type { Locator, Page } from "@playwright/test";

/** The "Story properties…" dialog, opened from the menu of either host. */
export class StoryPropertiesPage {
  readonly dialog: Locator;

  constructor(
    page: Page,
    private readonly openMenu: () => Promise<Locator>,
  ) {
    this.dialog = page.getByRole("dialog", { name: "Story properties" });
  }

  async open(): Promise<void> {
    const dropdown = await this.openMenu();
    await dropdown.getByRole("menuitem", { name: "Story properties…" }).click();
    await this.dialog.waitFor();
  }

  field(label: string): Locator {
    return this.dialog.getByLabel(label);
  }

  async apply(): Promise<void> {
    await this.dialog.getByRole("button", { name: "Apply" }).click();
  }
}

import type { Locator, Page } from "playwright-core";
import type { ToastFixture } from "../harness.js";

/** A point in the page's viewport, in CSS px. */
export interface PagePoint {
  readonly x: number;
  readonly y: number;
}

/** The part of the shell's handle the page objects call, typed structurally. */
interface ShellHandleLike {
  setStatus(status: { severity: "danger"; text: string }): void;
  readonly messages: { invalidFile(documentName: string): string };
  toast(request: {
    status: ToastFixture["status"];
    text: string;
    action?: { label: string; onSelect(): void };
  }): unknown;
}

/**
 * A page object for the chrome the shell mounts around a modeler, the same in every host: the
 * menu, its dialogs, the canvas slot and the shell's handle, wherever the page keeps it.
 */
export abstract class ShellPage {
  readonly #shellPath: readonly string[];

  /** `shellPath`: where the page keeps the shell's handle, a property path from `window`. */
  protected constructor(
    protected readonly page: Page,
    shellPath: string,
  ) {
    this.#shellPath = shellPath.split(".");
  }

  /** Opens the chrome's menu and returns its dropdown. */
  async openMenu(): Promise<Locator> {
    await this.page.locator('[data-chrome="menu"]').click();
    const dropdown = this.page.locator('.cd-shell-menu[role="menu"]');
    await dropdown.waitFor({ state: "visible" });
    return dropdown;
  }

  /**
   * Closes a dialog with `close` and waits for its close event: the dialog hands the focus back to
   * the menu trigger in a task of its own, which can run after a focus the test moves at once. The
   * shell removes the dialog once it closed, so the wait goes through a handle, which a locator
   * would lose with the element.
   */
  async closeDialog(dialog: Locator, close: () => Promise<void>): Promise<void> {
    type Watched = HTMLElement & { closed?: Promise<void> };
    const element = await dialog.elementHandle();
    if (!element) throw new Error("the dialog to close is not in the document");
    await element.evaluate((watched: Watched) => {
      watched.closed = new Promise<void>((resolve) =>
        watched.addEventListener("close", () => resolve(), { once: true }),
      );
    });
    await close();
    await element.evaluate((watched: Watched) => watched.closed);
  }

  /** The page coordinate at the given fractions of the canvas slot's box. */
  async canvasPoint(fractionX: number, fractionY: number): Promise<PagePoint> {
    const box = await this.page.locator(".cd-shell-canvas").boundingBox();
    if (!box) throw new Error("the canvas slot has no bounding box");
    return { x: box.x + box.width * fractionX, y: box.y + box.height * fractionY };
  }

  /** The kit's `show.status`: the status box with the shell's invalid-file text for the document. */
  async showInvalidFileStatus(documentName: string): Promise<void> {
    await this.page.evaluate(
      ({ path, documentName }) => {
        const shell = path.reduce<unknown>(
          (owner, key) => (owner as Record<string, unknown> | undefined)?.[key],
          window,
        ) as ShellHandleLike | undefined;
        if (!shell) throw new Error(`the page keeps no shell at window.${path.join(".")}`);
        shell.setStatus({ severity: "danger", text: shell.messages.invalidFile(documentName) });
      },
      { path: this.#shellPath, documentName },
    );
  }

  /** The kit's `show.toast`: the shell's toast with the fixture's status, text and action. */
  async toast({ status, text, actionLabel }: ToastFixture): Promise<void> {
    await this.page.evaluate(
      ({ path, status, text, actionLabel }) => {
        const shell = path.reduce<unknown>(
          (owner, key) => (owner as Record<string, unknown> | undefined)?.[key],
          window,
        ) as ShellHandleLike | undefined;
        if (!shell) throw new Error(`the page keeps no shell at window.${path.join(".")}`);
        shell.toast({
          status,
          text,
          ...(actionLabel ? { action: { label: actionLabel, onSelect() {} } } : {}),
        });
      },
      { path: this.#shellPath, status, text, actionLabel },
    );
  }

  /** The kit's `destroy`: tears down what the page mounted. */
  abstract destroy(): Promise<void>;
}

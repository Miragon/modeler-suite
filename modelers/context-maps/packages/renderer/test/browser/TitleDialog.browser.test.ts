import { afterEach, expect, test } from "vitest";
import { createTitleDialog } from "@miragon/context-maps-renderer";

const cleanups: Array<() => void> = [];

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** A chrome root with a menu trigger, as the shell hands it to the title dialog. */
function chromeRoot(): { root: HTMLElement; trigger: HTMLButtonElement } {
  const root = document.createElement("div");
  const trigger = document.createElement("button");
  root.append(trigger);
  document.body.append(root);
  cleanups.push(() => root.remove());
  return { root, trigger };
}

test("the title dialog edits the map title in a field and applies it once", async () => {
  const { root, trigger } = chromeRoot();
  let title = "Conference";
  const written: string[] = [];
  const dialog = createTitleDialog(
    { root, menu: { trigger }, messages: { close: "Close" } },
    {
      title: () => title,
      setTitle: (next) => {
        written.push(next);
        title = next;
      },
    },
  );

  dialog.open();
  const element = root.querySelector<HTMLDialogElement>("dialog.cm-title-dialog")!;
  expect(element.matches(":modal")).toBe(true);
  expect(element.querySelector("h3")?.textContent).toBe("Map title");
  const field = element.querySelector<HTMLInputElement>("input")!;
  expect(document.activeElement).toBe(field);
  expect(field.value).toBe("Conference");
  expect(element.querySelector("label")?.htmlFor).toBe(field.id);
  expect(
    [...element.querySelectorAll<HTMLButtonElement>(".cm-dialog-footer button")].map(
      (button) => `${button.textContent}:${button.dataset.variant}`,
    ),
  ).toEqual(["Cancel:secondary", "Apply:primary"]);

  field.value = "  Conference 2026  ";
  const closed = new Promise((resolve) =>
    element.addEventListener("close", resolve, { once: true }),
  );
  element.querySelector("form")!.requestSubmit();
  expect(dialog.isOpen()).toBe(false);
  expect(written).toEqual(["Conference 2026"]);
  await closed;
  expect(document.activeElement).toBe(trigger);

  dialog.open();
  expect(field.value).toBe("Conference 2026");
  element.querySelector("form")!.requestSubmit();
  dialog.open();
  field.value = "Discarded";
  element.querySelector<HTMLButtonElement>('[data-variant="secondary"]')!.click();
  expect(dialog.isOpen()).toBe(false);
  expect(written).toEqual(["Conference 2026"]);
  dialog.destroy();
  expect(root.querySelector("dialog")).toBeNull();
});

test("the Close button in the dialog's header discards the edit and gives the focus back", async () => {
  const { root, trigger } = chromeRoot();
  const written: string[] = [];
  const dialog = createTitleDialog(
    { root, menu: { trigger }, messages: { close: "Close dialog" } },
    {
      title: () => "Conference",
      setTitle: (next) => {
        written.push(next);
      },
    },
  );

  dialog.open();
  const element = root.querySelector<HTMLDialogElement>("dialog.cm-title-dialog")!;
  element.querySelector("input")!.value = "Discarded";
  const close = element.querySelector<HTMLButtonElement>(".cm-dialog-header .cm-dialog-close")!;
  expect(close.type).toBe("button");
  expect(close.getAttribute("aria-label")).toBe("Close dialog");
  expect(close.querySelector("svg")).not.toBeNull();

  const closed = new Promise((resolve) =>
    element.addEventListener("close", resolve, { once: true }),
  );
  close.click();
  expect(dialog.isOpen()).toBe(false);
  await closed;
  expect(written).toEqual([]);
  expect(document.activeElement).toBe(trigger);
  dialog.destroy();
});

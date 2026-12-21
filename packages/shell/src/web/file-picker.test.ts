import { describe, expect, it, vi } from "vitest";
import { FilePicker } from "./file-picker.js";

function pick(input: HTMLInputElement, file: File): void {
  Object.defineProperty(input, "files", { configurable: true, value: [file] });
  input.dispatchEvent(new Event("change"));
}

describe("FilePicker", () => {
  it("is a hidden file input that accepts the notation's types", () => {
    const picker = new FilePicker(document, [".storm", "text/plain"], vi.fn());
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');

    expect(input?.hidden).toBe(true);
    expect(input?.accept).toBe(".storm,text/plain");
    picker.remove();
  });

  it("opens the browser's dialog and hands on the file picked", () => {
    const onPick = vi.fn();
    const picker = new FilePicker(document, [".storm"], onPick);
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const click = vi.spyOn(input, "click").mockImplementation(() => undefined);
    const file = new File(["title A"], "a.storm");

    picker.open();
    pick(input, file);

    expect(click).toHaveBeenCalledOnce();
    expect(onPick).toHaveBeenCalledWith(file);
    picker.remove();
  });

  it("opens once for other types, then again for its own", () => {
    const picker = new FilePicker(document, [".cm", ".json"], vi.fn());
    const input = document.querySelector<HTMLInputElement>('input[type="file"]')!;
    const accepted: string[] = [];
    vi.spyOn(input, "click").mockImplementation(() => void accepted.push(input.accept));

    picker.open([".cml"]);
    picker.open();

    expect(accepted).toEqual([".cml", ".cm,.json"]);
    expect(document.querySelectorAll('input[type="file"]')).toHaveLength(1);
    picker.remove();
  });

  it("leaves nothing in the document once removed", () => {
    new FilePicker(document, [".storm"], vi.fn()).remove();

    expect(document.querySelector('input[type="file"]')).toBeNull();
  });
});

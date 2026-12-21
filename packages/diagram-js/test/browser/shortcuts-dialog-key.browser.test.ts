import { afterEach, describe, expect, it } from "vitest";
import { ShortcutsDialogKey } from "../../src/index.js";

const placed: Element[] = [];

afterEach(() => {
  for (const element of placed.splice(0)) element.remove();
});

function place<T extends Element>(element: T): T {
  document.body.append(element);
  placed.push(element);
  return element;
}

function keyOn(target: EventTarget, init: KeyboardEventInit): KeyboardEvent {
  const event = new KeyboardEvent("keydown", { bubbles: true, cancelable: true, ...init });
  let seen: KeyboardEvent | undefined;
  target.addEventListener("keydown", (received) => (seen = received as KeyboardEvent), {
    once: true,
  });
  target.dispatchEvent(event);
  return seen!;
}

describe("ShortcutsDialogKey", () => {
  const questionMark = new ShortcutsDialogKey("?", document);

  it("opens on the plain key outside a text field", () => {
    const canvas = place(Object.assign(document.createElement("div"), { tabIndex: 0 }));
    expect(questionMark.opens(keyOn(canvas, { key: "?" }))).toBe(true);
    expect(questionMark.opens(keyOn(canvas, { key: "/" }))).toBe(false);
    expect(questionMark.opens(keyOn(canvas, { key: "?", ctrlKey: true }))).toBe(false);
    expect(questionMark.opens(keyOn(canvas, { key: "?", metaKey: true }))).toBe(false);
    expect(questionMark.opens(keyOn(canvas, { key: "?", altKey: true }))).toBe(false);
    expect(questionMark.opens(keyOn(canvas, { key: "?", isComposing: true }))).toBe(false);
  });

  it("leaves the key to a text field and to whoever handled it", () => {
    const input = place(document.createElement("input"));
    const editable = place(
      Object.assign(document.createElement("div"), { contentEditable: "true" }),
    );
    const monaco = place(document.createElement("div"));
    monaco.className = "monaco-editor";
    const inMonaco = monaco.appendChild(document.createElement("span"));
    expect(questionMark.opens(keyOn(input, { key: "?" }))).toBe(false);
    expect(questionMark.opens(keyOn(editable, { key: "?" }))).toBe(false);
    expect(questionMark.opens(keyOn(inMonaco, { key: "?" }))).toBe(false);

    const canvas = place(document.createElement("div"));
    const handled = new KeyboardEvent("keydown", { key: "?", cancelable: true });
    handled.preventDefault();
    canvas.dispatchEvent(handled);
    expect(questionMark.opens(handled)).toBe(false);
  });

  it("sees an open dialog and a visible dialog role, not a closed or hidden one", () => {
    const dialog = place(document.createElement("dialog"));
    expect(questionMark.dialogShown()).toBe(false);
    dialog.show();
    expect(questionMark.dialogShown()).toBe(true);
    dialog.close();

    const hiddenRole = place(document.createElement("div"));
    hiddenRole.hidden = true;
    hiddenRole.append(Object.assign(document.createElement("div"), { role: "alertdialog" }));
    expect(questionMark.dialogShown()).toBe(false);

    const role = place(document.createElement("div"));
    role.setAttribute("role", "dialog");
    role.textContent = "Title";
    expect(questionMark.dialogShown()).toBe(true);
  });
});

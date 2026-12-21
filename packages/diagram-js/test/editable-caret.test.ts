import { describe, expect, it } from "vitest";
import { EditableCaret } from "../src/index.js";

describe("EditableCaret", () => {
  it("puts a collapsed caret after the field's last character", () => {
    const field = document.createElement("div");
    field.contentEditable = "true";
    field.append("Order ", Object.assign(document.createElement("b"), { textContent: "placed" }));
    document.body.append(field);
    window.getSelection()?.selectAllChildren(document.body);

    EditableCaret.toEnd(field);

    const range = window.getSelection()!.getRangeAt(0);
    expect(range.collapsed).toBe(true);
    expect(range.endContainer).toBe(field);
    expect(range.endOffset).toBe(field.childNodes.length);
    expect(window.getSelection()!.rangeCount).toBe(1);
    field.remove();
  });
});

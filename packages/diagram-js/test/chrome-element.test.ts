import { describe, expect, it } from "vitest";
import { ChromeElement } from "../src/index.js";

describe("ChromeElement", () => {
  it("makes the element with its classes and text", () => {
    const button = ChromeElement.of("button", "dialog__button dialog__button--primary", "Apply");
    expect(button).toBeInstanceOf(HTMLButtonElement);
    expect(button.className).toBe("dialog__button dialog__button--primary");
    expect(button.textContent).toBe("Apply");
  });

  it("leaves the content empty without a text, and takes an empty text as one", () => {
    expect(ChromeElement.of("div", "panel").childNodes).toHaveLength(0);
    expect(ChromeElement.of("span", "hint", "").textContent).toBe("");
  });
});

import { describe, expect, it } from "vitest";

import { defaultMessages } from "../core/index.js";
import { Ledger } from "./ledger.js";
import { createWatermark, WATERMARK_HREF } from "./watermark.js";

describe("createWatermark", () => {
  function create() {
    return createWatermark(document, defaultMessages, 0, new Ledger());
  }

  it("is one link to miragon.io that opens a new tab", () => {
    const { element } = create();
    expect(element.getAttribute("href")).toBe(WATERMARK_HREF);
    expect(new URL(WATERMARK_HREF).hostname).toBe("www.miragon.io");
    expect(element.target).toBe("_blank");
    expect(element.rel).toBe("noopener noreferrer");
    expect(element.getAttribute("aria-label")).toBe("Miragon");
    expect(element.dataset["chrome"]).toBe("watermark");
  });

  it("holds the comet and the wordmark as decorative graphics and says it opens a new tab", () => {
    const { element } = create();
    const graphics = [...element.querySelectorAll("svg")];
    expect(graphics.map((svg) => svg.getAttribute("class"))).toEqual([
      "cd-shell-watermark-komet",
      "cd-shell-watermark-wordmark",
    ]);
    expect(graphics.every((svg) => svg.getAttribute("aria-hidden") === "true")).toBe(true);
    const describedBy = element.getAttribute("aria-describedby");
    expect(element.querySelector(`#${describedBy}`)?.textContent).toBe(
      defaultMessages.opensInNewTab,
    );
  });

  it("removes itself on destroy", () => {
    const watermark = create();
    document.body.append(watermark.element);
    watermark.destroy();
    expect(document.body.contains(watermark.element)).toBe(false);
  });
});

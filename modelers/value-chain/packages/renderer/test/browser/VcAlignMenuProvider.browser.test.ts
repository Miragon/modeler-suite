import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Element } from "diagram-js/lib/model/Types";
import "../../src/assets/value-chain.css";
import { HidingHost, HOST_HIDINGS } from "./support/hiding-host.js";

describe("the alignment menu on a diagram the host hides, without the shell", () => {
  let host: HidingHost;

  beforeEach(async () => {
    host = await HidingHost.mount();
  });

  afterEach(() => {
    host.destroy();
  });

  it.each(HOST_HIDINGS)("aligns nothing once the host $how", async ({ hide, show }) => {
    const steps = host.shapes().filter((shape) => shape.vcType === "step");
    const positions = () => steps.map((shape) => `${shape.x},${shape.y}`).join(" ");
    const before = positions();
    const focused = await host.openPopupMenu(steps as unknown as Element[], "vc-align-elements", 0);
    hide(host.wrapper);

    host.expectLeftToPage(focused, [{ key: "Enter" }]);
    expect(positions()).toBe(before);
    expect(host.popupMenuIsOpen()).toBe(true);
    expect(document.activeElement).toBe(focused);

    show(host.wrapper);
    expect(host.pressKey(focused, { key: "Enter" }).defaultPrevented).toBe(true);
    expect(positions()).not.toBe(before);
  });
});

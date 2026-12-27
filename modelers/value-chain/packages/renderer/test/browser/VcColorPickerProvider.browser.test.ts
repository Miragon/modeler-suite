import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Element } from "diagram-js/lib/model/Types";
import "../../src/assets/value-chain.css";
import { HidingHost, HOST_HIDINGS } from "./support/hiding-host.js";

describe("the colour menu on a diagram the host hides, without the shell", () => {
  const STEP = "step-testing";

  let host: HidingHost;

  beforeEach(async () => {
    host = await HidingHost.mount();
  });

  afterEach(() => {
    host.destroy();
  });

  it.each(HOST_HIDINGS)("picks no colour once the host $how", async ({ hide, show }) => {
    const step = () => host.shape(STEP);
    const focused = await host.openPopupMenu(step() as unknown as Element, "vc-color-picker", 1);
    hide(host.wrapper);

    host.expectLeftToPage(focused, [{ key: "Enter" }]);
    expect(step().color).toBeUndefined();
    expect(host.popupMenuIsOpen()).toBe(true);
    expect(document.activeElement).toBe(focused);

    show(host.wrapper);
    expect(host.pressKey(focused, { key: "Enter" }).defaultPrevented).toBe(true);
    expect(step().color).toBeDefined();
  });
});

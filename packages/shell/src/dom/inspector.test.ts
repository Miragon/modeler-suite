import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { chrome, cleanup, installFakes, mount } from "../../test/support/dom.js";

beforeEach(installFakes);
afterEach(cleanup);

describe("inspector (guide §5.11)", () => {
  it("opens and closes the aside and the root attribute", () => {
    const { shell, root } = mount({ inspector: { label: "Properties" } });
    const aside = chrome(root, "inspector");
    expect(shell.inspector?.element).toBe(aside);
    shell.inspector?.open();
    expect(aside.hidden).toBe(false);
    expect(root.getAttribute("data-inspector")).toBe("open");
    expect(shell.inspector?.isOpen()).toBe(true);
    shell.inspector?.close();
    expect(aside.hidden).toBe(true);
    expect(root.hasAttribute("data-inspector")).toBe(false);
  });
});

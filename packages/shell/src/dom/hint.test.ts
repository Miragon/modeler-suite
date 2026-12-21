import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, installFakes, mount } from "../../test/support/dom.js";

beforeEach(installFakes);
afterEach(cleanup);

describe("empty-file hint (guide §13.5)", () => {
  it("shows text and the example button centred in the free rectangle", () => {
    const onInsertExample = vi.fn();
    const { shell, root } = mount({ emptyHint: { onInsertExample } });
    const hint = root.querySelector<HTMLElement>(".cd-shell-hint")!;
    shell.setEmptyHint(true);
    expect(hint.hidden).toBe(false);
    expect(hint.querySelector(".cd-shell-hint-text")?.textContent).toBe(
      "Pick a tool from the palette to start.",
    );
    const action = hint.querySelector<HTMLButtonElement>(".cd-shell-hint-action")!;
    expect(action.textContent).toBe("Insert example");
    expect(hint.style.inset).toBe("88px 24px 64px 24px");
    action.click();
    expect(onInsertExample).toHaveBeenCalledTimes(1);
    shell.setEmptyHint(false);
    expect(hint.hidden).toBe(true);
  });

  it("has no button without an example", () => {
    const { root } = mount({ emptyHint: {} });
    expect(root.querySelector(".cd-shell-hint-action")).toBeNull();
  });
});

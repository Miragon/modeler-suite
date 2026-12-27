import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { chrome, cleanup, installFakes, mount } from "../../test/support/dom.js";

beforeEach(installFakes);
afterEach(cleanup);

describe("problems pill (guide §5.10)", () => {
  it("shows count, accessible label and severity icon, hides at 0", () => {
    const onActivate = vi.fn();
    const { shell, root } = mount({ problems: { onActivate } });
    const pill = chrome(root, "problems");
    expect(pill.hidden).toBe(true);

    shell.setProblems({ count: 2, errors: 1 });
    expect(pill.hidden).toBe(false);
    expect(root.getAttribute("data-problems")).toBe("shown");
    expect(pill.textContent).toBe("2 problems");
    expect(pill.getAttribute("aria-label")).toBe("2 problems, 1 error");
    expect(pill.dataset.severity).toBe("danger");
    expect(pill.querySelector(".cd-shell-problems-icon svg circle")).not.toBeNull();

    shell.setProblems({ count: 1, errors: 0 });
    expect(pill.textContent).toBe("1 problem");
    expect(pill.getAttribute("aria-label")).toBe("1 problem, no errors");
    expect(pill.dataset.severity).toBe("warning");
    expect(pill.querySelector(".cd-shell-problems-icon svg circle")).toBeNull();

    pill.click();
    expect(onActivate).toHaveBeenCalledTimes(1);

    shell.setProblems({ count: 0, errors: 0 });
    expect(pill.hidden).toBe(true);
    expect(root.hasAttribute("data-problems")).toBe(false);
  });

  it("formats the numbers in the UI language", () => {
    const { shell, root } = mount({
      lang: "de",
      problems: { onActivate() {} },
      messages: {
        problems: (count, formatted) => `${formatted} ${count === 1 ? "Problem" : "Probleme"}`,
      },
    });
    shell.setProblems({ count: 1234, errors: 0 });
    expect(chrome(root, "problems").textContent).toBe("1.234 Probleme");
  });
});

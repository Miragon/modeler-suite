import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INVALID_STATUS_DELAY_MS } from "../core/index.js";
import { chrome, cleanup, installFakes, mount } from "../../test/support/dom.js";

beforeEach(installFakes);
afterEach(cleanup);

describe("status box (guide §5.12)", () => {
  it("shows a danger status as an alert at once, a warning as status, and hides at once", () => {
    const { shell, root } = mount();
    const status = chrome(root, "status");
    shell.setStatus({ severity: "danger", text: "Broken" });
    expect(status.hidden).toBe(false);
    expect(status.getAttribute("role")).toBe("alert");
    expect(status.dataset.severity).toBe("danger");
    expect(status.querySelector(".cd-shell-status-text")?.textContent).toBe("Broken");
    expect(status.querySelector(".cd-shell-status-icon svg")).not.toBeNull();

    shell.setStatus({ severity: "warning", text: "Careful" });
    expect(status.getAttribute("role")).toBe("status");
    expect(status.dataset.severity).toBe("warning");

    shell.setStatus(null);
    expect(status.hidden).toBe(true);
  });

  it("waits the delay from the first invalid import, not the last", () => {
    vi.useFakeTimers();
    const { shell, root } = mount();
    const status = chrome(root, "status");
    const invalid = {
      severity: "danger",
      text: shell.messages.invalidFile("Event Storming board"),
    } as const;
    shell.setStatus(invalid, { delayMs: INVALID_STATUS_DELAY_MS });
    vi.advanceTimersByTime(500);
    shell.setStatus(invalid, { delayMs: INVALID_STATUS_DELAY_MS });
    vi.advanceTimersByTime(299);
    expect(status.hidden).toBe(true);
    vi.advanceTimersByTime(1);
    expect(status.hidden).toBe(false);
    expect(status.textContent).toContain("isn't a valid Event Storming board right now");
  });

  it("drops a pending status on null, so a valid import in time shows nothing", () => {
    vi.useFakeTimers();
    const { shell, root } = mount();
    shell.setStatus({ severity: "danger", text: "Invalid" }, { delayMs: INVALID_STATUS_DELAY_MS });
    vi.advanceTimersByTime(700);
    shell.setStatus(null);
    vi.advanceTimersByTime(1000);
    expect(chrome(root, "status").hidden).toBe(true);
  });

  it("does not rewrite an unchanged text", () => {
    const { shell, root } = mount();
    shell.setStatus({ severity: "danger", text: "Invalid" });
    const text = chrome(root, "status").querySelector(".cd-shell-status-text")!;
    const node = text.firstChild;
    shell.setStatus({ severity: "danger", text: "Invalid" });
    expect(text.firstChild).toBe(node);
  });
});

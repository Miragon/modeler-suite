import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { INVALID_STATUS_DELAY_MS } from "../core/index.js";
import {
  FakeResizeObserver,
  chrome,
  cleanup,
  click,
  installFakes,
  mount,
  setContainerSize,
} from "../../test/support/dom.js";

beforeEach(installFakes);
afterEach(cleanup);

describe("legend (guide §5.10)", () => {
  it("renders once, with title, close button and the given start state", () => {
    const render = vi.fn((body: HTMLElement) => {
      body.innerHTML = '<div class="cd-shell-legend-row">Box</div>';
    });
    const { shell, root } = mount({ legend: { render, open: true } });
    const legend = chrome(root, "legend");
    expect(render).toHaveBeenCalledTimes(1);
    expect(render).toHaveBeenCalledWith(shell.legend?.body);
    const title = legend.querySelector(".cd-shell-legend-title");
    expect(legend.getAttribute("aria-labelledby")).toBe(title?.id);
    expect(title?.textContent).toBe("Legend");
    expect(legend.querySelector(".cd-shell-legend-close")?.getAttribute("aria-label")).toBe(
      "Close legend",
    );
    expect(legend.hidden).toBe(false);
    expect(root.getAttribute("data-legend")).toBe("open");
    expect(shell.legend?.isOpen()).toBe(true);
  });

  it.each([
    [390, 844],
    [441, 900],
    [1280, 900],
    [1920, 1200],
  ])("starts closed at %i × %ipx without a stored state, and without onToggle", (width, height) => {
    const onToggle = vi.fn();
    const { shell, root } = mount({ legend: { render() {}, onToggle } }, { width, height });
    expect(shell.legend?.isOpen()).toBe(false);
    expect(chrome(root, "legend").hidden).toBe(true);
    expect(root.hasAttribute("data-legend")).toBe(false);
    expect(onToggle).not.toHaveBeenCalled();
  });

  it.each([
    [true, 390, 844],
    [true, 1280, 900],
    [false, 1280, 900],
  ])(
    "starts as the stored state says (%s at %i × %ipx), whatever the container",
    (open, width, height) => {
      const onToggle = vi.fn();
      const { shell, root } = mount({ legend: { render() {}, open, onToggle } }, { width, height });
      expect(shell.legend?.isOpen()).toBe(open);
      expect(chrome(root, "legend").hidden).toBe(!open);
      expect(onToggle).not.toHaveBeenCalled();
    },
  );

  it("stays closed when a hidden tab gets its first size, and opens from the menu checkbox", () => {
    const onToggle = vi.fn();
    const { shell, root } = mount({ legend: { render() {}, onToggle } }, { width: 0, height: 0 });
    expect(shell.legend?.isOpen()).toBe(false);
    setContainerSize(root, 1280, 900);
    FakeResizeObserver.resize(root);
    expect(shell.legend?.isOpen()).toBe(false);
    expect(onToggle).not.toHaveBeenCalled();
    shell.menu.open();
    const entry = shell.menu.dropdown.querySelector<HTMLElement>('[data-menu-id="legend"]');
    expect(entry?.getAttribute("aria-checked")).toBe("false");
    entry?.click();
    expect(shell.legend?.isOpen()).toBe(true);
    expect(root.getAttribute("data-legend")).toBe("open");
    expect(onToggle.mock.calls).toEqual([[true]]);
  });

  it("closes from its button, reports every toggle and moves the focus to the trigger", () => {
    const onToggle = vi.fn();
    const { shell, root } = mount({
      legend: { render() {}, open: true, onToggle },
      menu: { export: [{ kind: "action", id: "png", label: "Export as PNG", onSelect() {} }] },
    });
    const close = chrome(root, "legend").querySelector<HTMLButtonElement>(
      ".cd-shell-legend-close",
    )!;
    close.focus();
    close.click();
    expect(shell.legend?.isOpen()).toBe(false);
    expect(chrome(root, "legend").hidden).toBe(true);
    expect(root.hasAttribute("data-legend")).toBe(false);
    expect(document.activeElement).toBe(shell.menu.trigger);
    shell.legend?.toggle();
    shell.legend?.setOpen(true);
    expect(onToggle.mock.calls).toEqual([[false], [true]]);
  });

  // WebKit and Firefox on macOS leave a clicked button unfocused: the click finds `<body>` focused.
  it("moves the focus to the trigger after a pointer click on its button, though the button took none", () => {
    const { shell, root } = mount({
      legend: { render() {}, open: true },
      menu: { export: [{ kind: "action", id: "png", label: "Export as PNG", onSelect() {} }] },
    });
    expect(document.activeElement).toBe(document.body);
    click(chrome(root, "legend").querySelector(".cd-shell-legend-close")!, 1);
    expect(shell.legend?.isOpen()).toBe(false);
    expect(document.activeElement).toBe(shell.menu.trigger);
  });
});

describe("legend on a read-only canvas (view-only, stays usable)", () => {
  it("closes from its card and reopens from the menu checkbox, never aria-disabled", () => {
    vi.useFakeTimers();
    const onToggle = vi.fn();
    const { shell, root } = mount({ legend: { render() {}, open: true, onToggle } });
    const close = chrome(root, "legend").querySelector<HTMLButtonElement>(".cd-shell-legend-close");
    shell.setReadOnly(true, { delayMs: INVALID_STATUS_DELAY_MS });
    vi.advanceTimersByTime(INVALID_STATUS_DELAY_MS);
    expect(root.hasAttribute("data-readonly")).toBe(true);
    expect(close?.hasAttribute("aria-disabled")).toBe(false);
    close?.click();
    expect(shell.legend?.isOpen()).toBe(false);

    shell.menu.open();
    const checkbox = shell.menu.dropdown.querySelector<HTMLElement>('[data-menu-id="legend"]');
    expect(checkbox?.hasAttribute("aria-disabled")).toBe(false);
    checkbox?.click();
    expect(shell.legend?.isOpen()).toBe(true);
    expect(onToggle.mock.calls).toEqual([[false], [true]]);
  });
});

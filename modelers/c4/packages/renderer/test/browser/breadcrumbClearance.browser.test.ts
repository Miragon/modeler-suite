import { afterEach, describe, expect, it } from "vitest";
import { insetsClearOfBreadcrumb } from "../../src/menu/index.js";
import { destroyMounted, mountModeler } from "./support/interaction/mount.js";

afterEach(() => destroyMounted());

describe("the fit keeps clear of the breadcrumb (P6.5)", () => {
  const INSETS = { top: 88, right: 24, bottom: 64, left: 24 };

  it("leaves 8px below the breadcrumb while it shows, and the insets as they are without it", async () => {
    const page = await mountModeler();
    const container = page.modeler.diagram.container;
    expect(insetsClearOfBreadcrumb(container, INSETS)).toEqual(INSETS);

    page.modeler.views.open("Containers", { cause: "user" });
    const breadcrumb = container.querySelector<HTMLElement>("nav.c4-breadcrumbs");
    expect(breadcrumb?.hidden).toBe(false);
    const bottom =
      breadcrumb!.getBoundingClientRect().bottom - container.getBoundingClientRect().top;
    expect(insetsClearOfBreadcrumb(container, INSETS)).toEqual({
      ...INSETS,
      top: Math.max(INSETS.top, Math.ceil(bottom) + 8),
    });
    expect(insetsClearOfBreadcrumb(container, { ...INSETS, top: 0 }).top).toBe(
      Math.ceil(bottom) + 8,
    );

    breadcrumb!.setAttribute("data-covered", "");
    expect(insetsClearOfBreadcrumb(container, INSETS)).toEqual(INSETS);
  });
});

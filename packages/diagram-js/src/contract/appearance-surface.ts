import type { AppearanceSurface, AppearanceTheme } from "@miragon/modeler-api";

/**
 * The contract's `appearance` (1.5) on a renderer's container: the host's request is written as
 * `data-cd-theme` and `data-cd-kontrast="hoch"`, view state only. A theme the canvas cannot draw
 * falls back to the first it can; an untyped host may send anything, so nothing here throws.
 */
export function appearanceSurface(
  container: () => HTMLElement,
  themes: readonly AppearanceTheme[],
  isDestroyed: () => boolean,
): AppearanceSurface {
  return {
    themes,
    set(request) {
      if (isDestroyed()) return;
      const fields: object = typeof request === "object" && request !== null ? request : {};
      const theme = "theme" in fields ? fields.theme : undefined;
      const contrast = "contrast" in fields ? fields.contrast : undefined;
      const drawn = themes.find((drawable) => drawable === theme) ?? themes[0] ?? "light";
      const element = container();
      element.setAttribute("data-cd-theme", drawn);
      if (contrast === "high") element.setAttribute("data-cd-kontrast", "hoch");
      else element.removeAttribute("data-cd-kontrast");
    },
  };
}

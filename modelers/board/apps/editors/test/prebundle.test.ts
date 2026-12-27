import { describe, expect, it } from "vitest";
import { sourceAliases } from "../build/aliases.mjs";
import { prebundle } from "../build/prebundle.mjs";

/**
 * What Vite pre-bundles (`build/prebundle.mjs`): a sorted list of third-party modules alone, with
 * what the board and the diagram-js renderers load. That this workspace resolves each of them is
 * held in `build-helpers.sync.test.ts`.
 */

describe("prebundle", () => {
  it("is sorted, without a repeat, and names third-party modules only", () => {
    expect(prebundle).toEqual([...new Set(prebundle)].sort());
    const own = prebundle.filter(
      (specifier) =>
        /^[./]|^node:|\.css$|\?/.test(specifier) ||
        sourceAliases.some(({ find }) => specifier === find || specifier.startsWith(`${find}/`)),
    );
    expect(own).toEqual([]);
  });

  // The list the browser project named by hand before the other modelers' sources came in.
  it("names what the board loads, the lazy note parts and the JSX runtimes included", () => {
    expect(prebundle).toEqual(
      expect.arrayContaining([
        "@miragon/modeler-api",
        "@xyflow/react",
        "dompurify",
        "lucide-react",
        "markdown-it",
        "react",
        "react-dom",
        "react-dom/client",
        "react/jsx-dev-runtime",
        "react/jsx-runtime",
        "yjs",
      ]),
    );
  });

  it("names what the diagram-js renderers load", () => {
    expect(prebundle).toEqual(
      expect.arrayContaining(["diagram-js/lib/Diagram", "tiny-svg", "yaml", "zod"]),
    );
    expect(
      prebundle.filter((specifier) => specifier.startsWith("diagram-js/")).length,
    ).toBeGreaterThan(40);
  });
});

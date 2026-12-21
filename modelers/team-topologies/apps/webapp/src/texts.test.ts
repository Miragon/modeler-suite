import { describe, expect, it } from "vitest";
import { TopologyFileError } from "./io/json";
import { TOPOLOGY_TEXTS, TabTitle } from "./texts";

describe("the web app's texts", () => {
  it("names the diagram in the tab, else the app", () => {
    expect(new TabTitle().of("  Payments platform ")).toBe(
      "Payments platform · Miragon Modeler for Team Topologies",
    );
    expect(new TabTitle().of(" ")).toBe("Miragon Modeler for Team Topologies");
    expect(new TabTitle().of(undefined)).toBe("Miragon Modeler for Team Topologies");
  });

  it("says why a file did not open", () => {
    const openFailed = TOPOLOGY_TEXTS.openFailed!;
    const failure = (reason: ConstructorParameters<typeof TopologyFileError>[0]) =>
      openFailed("shop.json", new TopologyFileError(reason, "detail"));

    expect(failure("not-accepted")).toBe("Can't open “shop.json”. Choose a .tt or .ttm.json file.");
    expect(failure("unreadable")).toBe(
      "Couldn't read “shop.json”. Check that the file contains a valid diagram.",
    );
    expect(failure("not-a-diagram")).toBe(
      "“shop.json” doesn't contain a Team Topologies diagram. Choose a .tt or .ttm.json file.",
    );
    expect(failure("invalid")).toBe(
      "Couldn't open “shop.json” because the diagram in it is invalid. Details in the console.",
    );
    expect(openFailed("shop.json", new Error("ids collide"))).toBe(
      "Couldn't display this diagram, so your current one stays. Details in the console.",
    );
  });

  it("names an export by its kind, and shows progress for the PNG only", () => {
    expect(TOPOLOGY_TEXTS.exported!("shop.png")).toBe("PNG exported");
    expect(TOPOLOGY_TEXTS.exported!("shop.svg")).toBe("SVG exported");
    expect(TOPOLOGY_TEXTS.exported!("shop.ttm.json")).toBe("JSON exported");
    expect(TOPOLOGY_TEXTS.exportingPicture!("png")).toBe("Exporting PNG…");
    expect(TOPOLOGY_TEXTS.exportingPicture!("svg")).toBeUndefined();
  });
});

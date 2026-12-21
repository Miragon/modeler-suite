import { describe, expect, it } from "vitest";
import { DocumentTitles, DownloadNames } from "./titles.js";

const titles = new DocumentTitles(["New board", "Untitled board"]);
const names = new DownloadNames(titles, "event-storming-board");

describe("DocumentTitles", () => {
  it("names a document by its title, trimmed", () => {
    expect(titles.name("  Order Checkout ")).toBe("Order Checkout");
  });

  it("names none for an empty or a placeholder title, in any case", () => {
    expect(titles.name(undefined)).toBeUndefined();
    expect(titles.name("  ")).toBeUndefined();
    expect(titles.name("new BOARD")).toBeUndefined();
    expect(titles.name("Untitled board")).toBeUndefined();
  });
});

describe("DownloadNames", () => {
  it("names a download after the document's title", () => {
    expect(names.of("Order Checkout", ".png")).toBe("order-checkout.png");
    expect(names.of("Order Checkout", ".storm")).toBe("order-checkout.storm");
    expect(names.of("Order Checkout", "-transparent@4x.png")).toBe(
      "order-checkout-transparent@4x.png",
    );
  });

  it("falls back to the notation's base for a title the app set itself or one without letters", () => {
    expect(names.of("New board", ".json")).toBe("event-storming-board.json");
    expect(names.of(undefined, ".svg")).toBe("event-storming-board.svg");
    expect(names.of("  ", ".svg")).toBe("event-storming-board.svg");
    expect(names.of("!!!", ".svg")).toBe("event-storming-board.svg");
  });

  it("writes ASCII: umlauts lose their marks, ß becomes ss, the length is capped", () => {
    expect(names.of("Größe & Übergabe", ".png")).toBe("grosse-ubergabe.png");
    expect(names.of("a".repeat(80), ".png")).toBe(`${"a".repeat(60)}.png`);
  });
});

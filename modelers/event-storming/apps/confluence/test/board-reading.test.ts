import { describe, expect, it } from "vitest";
import { BoardReading } from "../src/board-reading.js";

const BOARD = [
  "actor Customer [80, 300]",
  "command Place Order [240, 300]",
  "aggregate Order [420, 290]",
  "event Order Placed [620, 300]",
  "Customer -> Place Order",
  "Place Order -> Order",
  "Order -> Order Placed",
].join("\n");

describe("BoardReading", () => {
  it("names the stickies along the timeline and the aggregates with what they handle", () => {
    const reading = new BoardReading(BOARD);
    expect(reading.timeline()).toEqual([
      "Actor: Customer",
      "Command: Place Order",
      "Aggregate: Order",
      "Domain event: Order Placed",
    ]);
    expect(reading.aggregates()).toEqual(["Order: Place Order, Order Placed"]);
    expect(reading.outline().sections.map((section) => section.title)).toEqual([
      "Timeline",
      "Aggregates",
    ]);
  });

  it("reports an arrow to a sticky the board does not hold", () => {
    expect(new BoardReading(`${BOARD}\nCustomer -> Nowhere`).findings()).toEqual([
      expect.stringContaining("line 8:"),
    ]);
  });
});

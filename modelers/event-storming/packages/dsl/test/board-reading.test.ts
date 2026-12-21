import { describe, expect, it } from "vitest";
import { eventStormingNotation } from "../src/notation/index.js";

const BOARD = [
  "actor Customer [80, 300]",
  "command Place Order [240, 300]",
  "aggregate Order [420, 290]",
  "event Order Placed [620, 300]",
  "Customer -> Place Order",
  "Place Order -> Order",
  "Order -> Order Placed",
].join("\n");

describe("the Event Storming notation's reading of a board", () => {
  it("outlines the stickies along the timeline and the aggregates with what they handle", () => {
    expect(eventStormingNotation.outline(BOARD).sections).toEqual([
      {
        title: "Timeline",
        lines: [
          "Actor: Customer",
          "Command: Place Order",
          "Aggregate: Order",
          "Domain event: Order Placed",
        ],
      },
      { title: "Aggregates", lines: ["Order: Place Order, Order Placed"] },
    ]);
  });

  it("reports an arrow to a sticky the board does not hold as a warning with its code", () => {
    expect(eventStormingNotation.findings(`${BOARD}\nCustomer -> Nowhere`)).toEqual([
      expect.objectContaining({ line: 8, severity: "warning", text: "Customer -> Nowhere" }),
    ]);
  });
});

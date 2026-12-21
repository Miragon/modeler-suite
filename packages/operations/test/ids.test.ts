/**
 * The slug's final trim takes linear time on any input. CodeQL (js/polynomial-redos) flagged it on
 * a run of `-`. It changed after the copy from designIQ 88f47b9: a fix beyond "moved as measured"
 * (modelers/board/CLAUDE.md, reason 5), and this is its test. The slug's results are designIQ's
 * processIdFromName's, as before.
 */
import { expect, test } from "vitest";

import { kebabOf, slugOf } from "../src/index.js";

test("the slug trims one separator at either end and keeps designIQ's results", () => {
  const cases: [name: string, kebab: string][] = [
    ["Billing", "billing"],
    ["  Order -- to -- Cash  ", "order-to-cash"],
    ["--Äpfel & Birnen--", "apfel-birnen"],
    ["Straße", "strasse"],
    ["Café́ au lait!", "cafe-au-lait"],
    ["!!!", ""],
    ["-", ""],
    ["", ""],
    [`a${"-".repeat(200_000)}b`, "a-b"],
  ];
  for (const [name, kebab] of cases) expect(kebabOf(name), name.slice(0, 40)).toBe(kebab);
  expect(slugOf("  Order -- to -- Cash  ")).toBe("order_to_cash");
});

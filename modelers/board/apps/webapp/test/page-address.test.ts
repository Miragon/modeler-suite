import { describe, expect, test } from "vitest";
import { PageAddress } from "../src/page-address.js";

describe("PageAddress.resetRequested", () => {
  test.each(["?reset", "?reset=", "?reset=1", "?a=1&reset", "reset"])(
    "%s asks for it",
    (search) => {
      expect(new PageAddress(search).resetRequested()).toBe(true);
    },
  );

  test.each(["", "?", "?resetting", "?a=reset", "?Reset"])("'%s' does not", (search) => {
    expect(new PageAddress(search).resetRequested()).toBe(false);
  });
});

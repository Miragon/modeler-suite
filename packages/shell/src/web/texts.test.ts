import { describe, expect, it } from "vitest";
import { DefaultWebTexts } from "./texts.js";

describe("DefaultWebTexts.with", () => {
  it("says a link that can't be made as it says a refused copy, unless told otherwise", () => {
    expect(new DefaultWebTexts("Note", "note").with().linkNotCreated).toBe(
      "Couldn't copy the link. Copy it from the address bar instead.",
    );
    expect(
      new DefaultWebTexts("Note", "note").with({ linkNotCopied: "No copy." }).linkNotCreated,
    ).toBe("No copy.");
    expect(
      new DefaultWebTexts("Note", "note").with({
        linkNotCopied: "No copy.",
        linkNotCreated: "No link.",
      }).linkNotCreated,
    ).toBe("No link.");
  });
});

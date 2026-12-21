import { describe, expect, it } from "vitest";
import { ARCHITECTURE_ROOTS } from "./support/architecture-roots";
import { scanEncapsulation, suiteTypeNames } from "./support/encapsulation-scan";

/** C4, C5 and C6 of docs/architecture/rules.md across the suite: no root has a finding. */

const suiteTypes = suiteTypeNames(ARCHITECTURE_ROOTS.map((root) => root.path));

describe.each(ARCHITECTURE_ROOTS)("encapsulation of $name", ({ path }) => {
  it("has no finding", () => {
    expect(
      scanEncapsulation(path, suiteTypes).map((finding) => `${finding.id}: ${finding.detail}`),
    ).toEqual([]);
  });
});

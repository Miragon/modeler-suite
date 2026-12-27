import { grandfatheredCeilings, sharedPackageOxlintConfig } from "../../tooling/oxlint.mjs";

export default sharedPackageOxlintConfig(import.meta.dirname, {
  overrides: [
    // mergeItemsByOccurrence is published with five parameters: an object would break its callers
    grandfatheredCeilings("src/merge.ts", { params: 5 }),
  ],
});

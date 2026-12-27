import { grandfatheredCeilings, sharedPackageOxlintConfig } from "../../tooling/oxlint.mjs";

export default sharedPackageOxlintConfig(import.meta.dirname, {
  overrides: [
    grandfatheredCeilings("src/testing/dialog-facts.ts", { functionLines: 231 }),
    grandfatheredCeilings("src/testing/page-tools.ts", { functionLines: 159 }),
  ],
});

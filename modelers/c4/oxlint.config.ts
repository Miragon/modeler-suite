import { grandfatheredCeilings, modelerOxlintConfig } from "../../tooling/oxlint.mjs";

export default modelerOxlintConfig(import.meta.dirname, {
  overrides: [
    // `deriveIdentifier` is published API of @miragon/c4-schema-model, used by the renderer's tests.
    grandfatheredCeilings("packages/schema-model/src/identifiers.ts", { params: 5 }),
  ],
});

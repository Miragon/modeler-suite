import { modelerOxlintConfig } from "../../tooling/oxlint.mjs";

const EGON_CORE_MESSAGE =
  "The schema model reads EGN text without the editor: only the renderer and the apps import egon-core.";

export default modelerOxlintConfig(import.meta.dirname, {
  domFreeRestrictedImports: {
    paths: [{ name: "egon-core", message: EGON_CORE_MESSAGE }],
    patterns: [{ group: ["egon-core/**"], message: EGON_CORE_MESSAGE }],
  },
});

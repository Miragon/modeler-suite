import { modelerOxlintConfig } from "../../tooling/oxlint.mjs";

const EGON_CORE_MESSAGE =
  "The schema model reads EGN text without the editor: it takes egon-core/document, which needs no diagram-js and no DOM, and only the renderer and the apps import the rest of egon-core.";

export default modelerOxlintConfig(import.meta.dirname, {
  domFreeRestrictedImports: {
    paths: [{ name: "egon-core", message: EGON_CORE_MESSAGE }],
    patterns: [{ group: ["egon-core/**", "!egon-core/document"], message: EGON_CORE_MESSAGE }],
  },
});

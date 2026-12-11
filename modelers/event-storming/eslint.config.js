import globals from "globals";
import { modelerEslintConfig } from "../../tooling/eslint.mjs";

const grandfatheredDslCeilings = {
  files: ["packages/dsl/src/parser.ts", "packages/dsl/src/serializer.ts"],
  rules: {
    complexity: ["error", 130],
    "max-lines-per-function": ["error", { max: 600, skipBlankLines: true, skipComments: true }],
  },
};

const confluenceHarnessPage = {
  files: ["apps/confluence/harness/public/**/*.js"],
  languageOptions: { globals: globals.browser },
};

export default modelerEslintConfig(
  import.meta.dirname,
  grandfatheredDslCeilings,
  confluenceHarnessPage,
);

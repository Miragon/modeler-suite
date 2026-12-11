import { modelerEslintConfig } from "../../tooling/eslint.mjs";

const grandfatheredDslCeilings = {
  files: ["packages/dsl/src/parser.ts", "packages/dsl/src/serializer.ts"],
  rules: {
    complexity: ["error", 130],
    "max-lines-per-function": ["error", { max: 600, skipBlankLines: true, skipComments: true }],
  },
};

const notionDevShellCache = { ignores: ["apps/notion/.dev-shell/**", "apps/notion/.deploy/**"] };

export default modelerEslintConfig(
  import.meta.dirname,
  grandfatheredDslCeilings,
  notionDevShellCache,
);

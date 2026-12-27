import { modelerOxlintConfig } from "../../tooling/oxlint.mjs";

const REACT_HOOKS_RULES = {
  "react/rules-of-hooks": "error",
  "react/exhaustive-deps": "warn",
  // The React Compiler's rules: no component of the modeler goes through it.
  "react/immutability": "off",
  "react/set-state-in-effect": "off",
} as const;

export default modelerOxlintConfig(import.meta.dirname, {
  plugins: ["react"],
  overrides: [
    {
      files: ["packages/ui/**/*.{ts,tsx}"],
      env: { browser: true },
      rules: {
        ...REACT_HOOKS_RULES,
        "react/only-export-components": ["warn", { allowConstantExport: true }],
      },
    },
    { files: ["apps/vscode/**/*.tsx"], rules: REACT_HOOKS_RULES },
  ],
});

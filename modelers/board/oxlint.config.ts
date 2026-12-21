import { grandfatheredCeilings, modelerOxlintConfig } from "../../tooling/oxlint.mjs";

export default modelerOxlintConfig(import.meta.dirname, {
  plugins: ["react"],
  overrides: [
    {
      files: ["packages/renderer/**/*.{ts,tsx}"],
      rules: {
        "react/rules-of-hooks": "error",
        "react/exhaustive-deps": "warn",
        // The React Compiler's rules: no component of the board goes through it.
        "react/immutability": "off",
        "react/set-state-in-effect": "off",
      },
    },
    // Moved as measured (CLAUDE.md): a parameter object would change a moved signature.
    grandfatheredCeilings("packages/renderer/src/arming/arming-motion.ts", { params: 6 }),
    grandfatheredCeilings("packages/renderer/src/arming/arming-transitions.ts", { params: 5 }),
    grandfatheredCeilings("packages/renderer/src/arming/viewport-watch.ts", { params: 6 }),
    grandfatheredCeilings("packages/renderer/src/arming/zoom-guards.ts", { params: 6 }),
    grandfatheredCeilings("packages/renderer/src/collaborative/imports.ts", { params: 5 }),
    grandfatheredCeilings("packages/renderer/src/host/defaults.ts", { params: 5 }),
  ],
});

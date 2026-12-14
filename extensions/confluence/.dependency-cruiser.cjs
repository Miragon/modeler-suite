const { cruiseOptions } = require("../../tooling/dependency-cruiser.cjs");

/**
 * The Forge app's two sides: `backend/` (the functions, Node) on the package's server entry and
 * the notations' DOM-free `./notation`; `src/` (the Custom UI frames) on its browser entry and the
 * notations' `./editor`. `generated/` holds what build.mjs writes from notation-apps.mjs:
 * `notations.ts` for the functions, one entry per frame for the browser.
 */
const functions = "^(backend/|generated/notations\\.ts$)";
const frames = "^(src/|generated/(?!notations\\.ts$))";
const notationApp = "node_modules/[^/]+-confluence/";

module.exports = {
  forbidden: [
    {
      name: "functions-on-server-entry",
      comment: "The functions use @miragon/modeler-confluence/server only: no DOM, no shell.",
      severity: "error",
      from: { path: functions },
      to: {
        path: "@miragon/modeler-confluence",
        pathNot: "@miragon/modeler-confluence/src/server/index\\.ts$",
      },
    },
    {
      name: "functions-on-notations",
      comment: "The functions take a notation's DOM-free ./notation, never its ./editor.",
      severity: "error",
      from: { path: functions },
      to: { path: notationApp, pathNot: "-confluence/src/notation\\.ts$" },
    },
    {
      name: "forge-server-only-in-functions",
      comment: "@forge/api and @forge/realtime run in the functions only.",
      severity: "error",
      from: { pathNot: functions },
      to: { path: "@forge/(api|realtime)(/|$)" },
    },
    {
      name: "forge-bridge-only-in-frames",
      comment: "@forge/bridge runs in the Custom UI frames only.",
      severity: "error",
      from: { path: functions },
      to: { path: "@forge/bridge" },
    },
    {
      name: "frames-on-browser-entry",
      comment: "The frames use the package's browser entry (.), never ./server or ./testing.",
      severity: "error",
      from: { path: frames },
      to: {
        path: "@miragon/modeler-confluence",
        pathNot: "@miragon/modeler-confluence/src/browser/index\\.ts$",
      },
    },
    {
      name: "frames-on-notation-entries",
      comment: "The frames take a notation's ./editor and ./notation, nothing else of its app.",
      severity: "error",
      from: { path: frames },
      to: { path: notationApp, pathNot: "-confluence/src/(notation|editor)\\.ts$" },
    },
    {
      name: "functions-and-frames-apart",
      comment: "backend/ and src/ share nothing but the package and the notations.",
      severity: "error",
      from: { path: "^(backend|src)/" },
      to: { path: "^(backend|src)/", pathNot: "^$1/" },
    },
    {
      name: "no-circular",
      comment: "No circular dependencies.",
      severity: "error",
      from: {},
      to: { circular: true },
    },
  ],
  // The functions' bundle, where Forge looks for handlers: built output, not source.
  options: { ...cruiseOptions, exclude: { path: "^src/generated/" } },
};

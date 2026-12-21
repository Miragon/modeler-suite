/**
 * The web demo's start card, as web.ts hands it to mountShell and as the Vite config writes it into
 * web.html before the script runs (webStartMarkup): the same texts, so the card stays in place.
 */
export const DEMO_START = {
  title: "Demo Modeler",
  text: "Start a new diagram, or explore the example.",
  dropHint: "Or drop a .demo or .json file here",
} as const;

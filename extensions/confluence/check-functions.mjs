// Loads the built functions in Node, as Forge's runtime does, and fails when a handler that
// manifest.yml names is no function of the bundle: a renamed or lost export would otherwise
// deploy, and Forge would answer that tool or the page export with an error.
import { readFile } from "node:fs/promises";

const manifest = await readFile(new URL("manifest.yml", import.meta.url), "utf8");
const handlers = [...manifest.matchAll(/handler: generated\/backend\.(\w+)/g)].map(
  (match) => match[1],
);
const backend = await import(new URL("src/generated/backend.js", import.meta.url).href);
const missing = handlers.filter((handler) => typeof backend[handler] !== "function");
if (handlers.length === 0 || missing.length > 0) {
  console.error(
    `manifest.yml names handlers the functions lack: ${missing.join(", ") || "none found"}`,
  );
  process.exit(1);
}
console.log(`Every handler of manifest.yml is a function: ${handlers.join(", ")}`);

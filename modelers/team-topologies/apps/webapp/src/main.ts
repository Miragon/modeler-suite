// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
// Imported here because the production build drops the entry's side-effect import; the chrome's
// stylesheet comes last.
import "@miragon/team-topologies-renderer/assets/team-topologies.css";
import "@miragon/team-topologies-ui/ui.css";
import "@miragon/modeler-shell/shell.css";
import { TopologyWebApp } from "./topology-web-app";

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

const app = await TopologyWebApp.launch(root, `${import.meta.env.BASE_URL}miragon-komet-blau.svg`);

// The dev server only: the e2e suite runs against it, and a production page keeps its teardown private.
if (import.meta.env.DEV) {
  Object.assign(globalThis, { __ttModeler: app.canvas.modeler, __ttApp: app });
}

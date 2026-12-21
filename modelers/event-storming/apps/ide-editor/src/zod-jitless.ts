import { config } from "zod";

// The webview CSP forbids eval. Zod probes for it with `new Function` when the board schemas are
// built, and the browser reports every probe as a CSP violation even though zod catches the
// error. The editor imports it first, so it runs before any schema module.
config({ jitless: true });

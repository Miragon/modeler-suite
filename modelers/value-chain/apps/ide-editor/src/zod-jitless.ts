import { config } from "zod";

// The webview CSP forbids eval, and the browser reports Zod's `new Function` probe as a violation.
// The editor imports this first, before any schema module.
config({ jitless: true });

import { config } from "zod";

// The webview CSP forbids eval, and the browser reports Zod's `new Function` probe as a violation.
// Imported first by editor.ts, so it runs before any schema module.
config({ jitless: true });

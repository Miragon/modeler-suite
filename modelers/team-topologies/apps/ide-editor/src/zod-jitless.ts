import { config } from "zod";

// The webview's CSP forbids eval, and Zod's probe for it would report a violation; editor.ts imports
// this first, before any schema module.
config({ jitless: true });

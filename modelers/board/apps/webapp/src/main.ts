// Geist and Geist Mono (Miragon's typefaces, SIL OFL), self-hosted: no font CDN (offline, GDPR).
import "@fontsource-variable/geist/wght.css";
import "@fontsource-variable/geist-mono/wght.css";
import { BoardApp } from "./app.js";
import { PageAddress } from "./page-address.js";
import { type KeyValueStore, Storages } from "./storage.js";

const root = document.getElementById("app");
if (!root) throw new Error("index.html has no #app root.");

/**
 * Where the web app keeps what it keeps: the browser's storage, or memory where that is blocked.
 */
class PageStore {
  constructor(private readonly page: Window) {}

  /** A browser that blocks its storage throws on the read of the property itself. */
  store(): KeyValueStore {
    try {
      return this.page.localStorage;
    } catch {
      return Storages.memoryStore();
    }
  }
}

const { search } = window.location;
const app = new BoardApp(root, {
  storage: new PageStore(window).store(),
  search,
  komet: `${import.meta.env.BASE_URL}miragon-komet-blau.svg`,
});
// `?reset` has done its work by now: left in the address, the next reload would reset again.
if (new PageAddress(search).resetRequested()) {
  const address = new URL(window.location.href);
  address.searchParams.delete("reset");
  window.history.replaceState(null, "", address);
}

/** For the console and the e2e suite: the app with the editor of the open document. */
Object.assign(globalThis as Record<string, unknown>, { __boardApp: app });

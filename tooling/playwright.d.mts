import type { PlaywrightTestConfig, Project } from "@playwright/test";

/** The base URLs of the two dev servers a modeler's e2e suite runs against. */
export interface ModelerE2eUrls {
  readonly webapp: string;
  readonly webview: string;
}

export interface ModelerPlaywrightOptions {
  /** The default ports of the web app's and the webview's dev server. */
  readonly ports: { readonly webapp: number; readonly webview: number };
  /** The web app's dev script; default `"dev:app"`. */
  readonly webappScript?: string;
  /** The spec files the web app runs in WebKit as well (project `webapp-webkit`). */
  readonly webkitSpecs?: readonly string[];
  /** Whether the suite has Orca specs (project `orca-editor`); default `true`. */
  readonly orca?: boolean;
  readonly snapshotPathTemplate?: string;
  /** Adjusts the default projects. */
  readonly projects?: (defaults: Project[], urls: ModelerE2eUrls) => Project[];
}

export function modelerPlaywrightConfig(options: ModelerPlaywrightOptions): PlaywrightTestConfig;

import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import { ShippedWebview } from '@miragon/modeler-shell/testing/webview-bundle';
import { diagramNotation } from '@miragon/__NOTATION__-dsl/notation';

const extensionFolder = dirname(createRequire(import.meta.url).resolve('__REPO__/package.json'));

/** The kit's `csp` case: the extension built for production once per worker, the example. */
export const shippedWebview = new ShippedWebview({
  app: extensionFolder,
  build: ['esbuild.config.mjs', '--production'],
  title: '__DISPLAY_NAME__',
  themes: diagramNotation.themes,
  text: diagramNotation.exampleText,
});
